import { secrets } from "@/lib/local/secrets.server";
import { all, audit, clip, membershipFor, newRef } from "@/lib/workspace.server";
import { PROVIDER_STATES, REAL_PROVIDERS, providerById } from "@/lib/social/providers";
import {
  buildAuthorizeUrl,
  createPkce,
  discoverResources,
  discoveryImplemented,
  exchangeCode,
  exchangeForLongLivedUserToken,
  oauthReadinessState,
  revokeAccessToken,
  signState,
  verifyState,
} from "@/lib/social/providers/oauth.server";
import { loadCredential, revokeCredential, storeCredential, vaultStatus } from "@/lib/social/vault.server";

/**
 * Real provider OAuth, server side only.
 *
 * Every operation refuses with a precise CONFIGURATION_REQUIRED message until the
 * operator supplies an OAuth app, a state signing secret, a callback URL and the vault
 * key. No operation fabricates a connection, and no operation returns a token.
 */

const STATE_TTL_MS = 10 * 60_000;

/**
 * "This state row has not been consumed yet".
 *
 * The data layer stores an absent field as null and does not match `$exists: false`,
 * so a single condition on the field being unset would silently never match — every
 * first callback would look like a replay. Rows are created with an empty string and
 * the null branch covers rows written before that.
 */
export const UNCONSUMED_STATE = { $or: [{ consumed_at: "" }, { consumed_at: null }] };

const credentialsFor = (provider) => ({
  clientId: secrets.get(provider?.oauth?.client_id_secret ?? "") ?? "",
  clientSecret: secrets.get(provider?.oauth?.client_secret_secret ?? "") ?? "",
  stateSecret: secrets.get("OAUTH_STATE_SECRET") ?? "",
  callbackUrl: secrets.get("OAUTH_REDIRECT_URI") ?? "",
});

/** Server-side readiness for one provider. Contains no secret, only which are missing. */
export function providerReadiness(provider) {
  const credentials = credentialsFor(provider);
  const vault = vaultStatus();
  const verdict = oauthReadinessState(provider, { ...credentials, vaultConfigured: vault.configured });

  return {
    id: provider.id,
    label: provider.label,
    state: verdict.state,
    missing: verdict.missing,
    discoveryImplemented: discoveryImplemented(provider),
    multiResource: !!provider.oauth?.multi_resource,
    resourceKind: provider.oauth?.resource_kind ?? "",
    idempotency: provider.oauth?.idempotency ?? "none",
    endpointsVerified: false,
    scopes: provider.requiredScopes ?? [],
  };
}

/** The readiness matrix for every real provider. */
export function providerMatrix() {
  const vault = vaultStatus();
  return {
    vault: { configured: vault.configured, code: vault.code, keyVersion: vault.keyVersion, reason: vault.reason },
    providers: REAL_PROVIDERS.map(providerReadiness),
  };
}

export async function readinessForWorkspace(db, userId, workspaceId) {
  await membershipFor(db, userId, workspaceId);
  return providerMatrix();
}

export async function startAuthorization(db, user, { workspaceId, providerId }) {
  const membership = await membershipFor(db, user.id, workspaceId);
  if (!["owner", "admin", "manager"].includes(membership.role)) {
    throw new Error("Your workspace role cannot connect social accounts.");
  }

  const provider = providerById(providerId);
  if (!provider || provider.mode !== "oauth") throw new Error("Unknown provider.");

  const readiness = providerReadiness(provider);
  if (readiness.state === PROVIDER_STATES.CONFIGURATION_REQUIRED) {
    throw new Error(
      `CONFIGURATION_REQUIRED: ${provider.label} needs ${readiness.missing.join(", ")}. Ask a workspace administrator to configure them.`,
    );
  }

  const credentials = credentialsFor(provider);
  const pkce = provider.oauth?.pkce ? await createPkce() : null;
  const nonce = newRef();
  const expiresAt = new Date(Date.now() + STATE_TTL_MS).toISOString();

  const signed = await signState(
    { w: workspaceId, p: provider.id, n: nonce, u: user.id, exp: Date.now() + STATE_TTL_MS },
    credentials.stateSecret,
  );
  if (!signed.ok) throw new Error(`CONFIGURATION_REQUIRED: ${signed.message}`);

  await db.entities.OAuthState.create({
    workspace_id: workspaceId,
    provider: provider.id,
    nonce,
    redirect_uri: credentials.callbackUrl,
    code_verifier: pkce?.verifier ?? "",
    requested_by_id: user.id,
    expires_at: expiresAt,
    consumed_at: "",
  });

  const url = buildAuthorizeUrl({
    provider,
    clientId: credentials.clientId,
    redirectUri: credentials.callbackUrl,
    state: signed.state,
    codeChallenge: pkce?.challenge,
    extra: provider.oauth?.extra_authorize_params,
  });
  if (!url.ok) throw new Error(`CONFIGURATION_REQUIRED: ${url.message}`);

  await audit(db, user, workspaceId, "provider.authorization_started", "SocialConnection", nonce, provider.id);
  return { authorization_url: url.url, expires_at: expiresAt, provider: provider.id };
}

/**
 * Consumes a callback. The state is verified, the nonce is consumed exactly once, then
 * the code is exchanged and every discovered resource becomes its own connection — one
 * authorization, many eligible pages.
 */
export async function completeProviderAuthorization({ db, state, code, error, fetchImpl }) {
  const stateSecret = secrets.get("OAUTH_STATE_SECRET") ?? "";
  const verified = await verifyState(state, stateSecret, { maxAgeMs: STATE_TTL_MS });
  if (!verified.ok) return { ok: false, code: verified.code, message: verified.message };
  if (error) return { ok: false, code: "provider_error", message: "The provider reported that authorization was not granted." };

  const { w: workspaceId, p: providerId, n: nonce, u: userId } = verified.payload ?? {};
  const provider = providerById(providerId);
  if (!provider || provider.mode !== "oauth") return { ok: false, code: "unknown_provider", message: "Unknown provider." };

  const pending = await all(db.entities.OAuthState, { workspace_id: workspaceId, provider: providerId, nonce }, { limit: 1 });
  const record = pending[0];
  if (!record) return { ok: false, code: "state_unknown", message: "This authorization request is not known." };
  if (record.consumed_at) return { ok: false, code: "state_replayed", message: "This authorization request was already used." };
  if (new Date(record.expires_at).getTime() < Date.now()) {
    return { ok: false, code: "state_expired", message: "This authorization request expired." };
  }

  // Single use: only one callback can win this conditional write.
  const consumed = await db.entities.OAuthState.updateMany(
    { id: record.id, workspace_id: workspaceId, ...UNCONSUMED_STATE },
    { $set: { consumed_at: new Date().toISOString() } },
  );
  if (!consumed?.updated) return { ok: false, code: "state_replayed", message: "This authorization request was already used." };

  const credentials = credentialsFor(provider);
  const exchange = await exchangeCode({
    provider,
    clientId: credentials.clientId,
    clientSecret: credentials.clientSecret,
    code,
    redirectUri: record.redirect_uri,
    codeVerifier: record.code_verifier,
    fetchImpl,
  });
  if (!exchange.ok) return { ok: false, code: exchange.code, message: exchange.message };

  // Meta: the code exchange yields a SHORT-LIVED USER token. Discovery — and every later
  // Page-token derivation — must run on a long-lived user token, so it is exchanged once
  // here. `fb_exchange_token` is applied to the user token only; a Page token is never
  // sent to it.
  let userToken = exchange.token.access_token;
  let userTokenExpiresAt = exchange.token.expiresAt;
  if (provider.oauth?.user_token_exchange === "fb_exchange_token") {
    const longLived = await exchangeForLongLivedUserToken({
      provider,
      clientId: credentials.clientId,
      clientSecret: credentials.clientSecret,
      token: userToken,
      fetchImpl,
    });
    if (!longLived.ok) return { ok: false, code: longLived.code, message: longLived.message };
    userToken = longLived.token;
    userTokenExpiresAt = longLived.expiresAt || "";
  }

  const discovery = await discoverResources({ provider, token: userToken, fetchImpl });
  const resources =
    discovery.ok && discovery.resources.length
      ? discovery.resources
      : [
          {
            id: `${provider.id}_authorization`,
            name: provider.label,
            kind: provider.accountTypes?.[0] ?? "account",
            detail: "",
            token: "",
          },
        ];

  const created = [];
  const existing = await all(db.entities.SocialConnection, { workspace_id: workspaceId, provider: provider.id }, { limit: 200 });

  // What gets sealed for one discovered resource.
  //
  //  - `token` is the credential that actually publishes: the Page's own token for a
  //    Page, and the linked Page's token for an Instagram professional account. The user
  //    token is never substituted for it — publishing as the Page with a user token is
  //    not the documented call and would be refused.
  //  - `refreshToken` is the renewal material: the long-lived USER token for Meta (which
  //    is what Page tokens are re-derived from), the provider's refresh token otherwise.
  const needsOwnToken = !!provider.oauth?.resource_token_required;
  const credentialFor = (resource) => ({
    token: resource.token || (needsOwnToken ? "" : userToken),
    refreshToken:
      provider.oauth?.user_token_exchange === "fb_exchange_token" ? userToken : exchange.token.refresh_token,
    expiresAt: userTokenExpiresAt,
    pageId: resource.page_id ?? "",
  });

  for (const resource of resources) {
    // One authorization can be repeated; the same Page must not become a second
    // connection in the same workspace. An existing one is refreshed in place.
    const already = existing.find((row) => row.external_account_id === resource.id);
    const credential = credentialFor(resource);
    if (already) {
      const sealedExisting = credential.token
        ? await storeCredential(db, {
            workspaceId,
            connectionId: already.id,
            provider: provider.id,
            token: credential.token,
            refreshToken: credential.refreshToken,
            expiresAt: credential.expiresAt,
            pageId: credential.pageId,
          })
        : {
            ok: false,
            message: `${provider.label} returned no credential for this account, so it cannot publish yet. Reconnect it.`,
          };
      const refreshed = await db.entities.SocialConnection.update(already.id, {
        display_name: clip(resource.name, 120),
        account_type: resource.kind,
        status: sealedExisting.ok ? "connected" : "needs_attention",
        granted_scopes: exchange.token.scopes,
        token_expires_at: credential.expiresAt,
        last_validated_at: new Date().toISOString(),
        last_error: sealedExisting.ok ? "" : clip(sealedExisting.message, 300),
        ...(sealedExisting.ok ? { credential_ref: `vault:${sealedExisting.id}` } : {}),
      });
      created.push({ connection_id: refreshed.id, resource: resource.name, already_connected: true });
      continue;
    }

    const connection = await db.entities.SocialConnection.create({
      workspace_id: workspaceId,
      provider: provider.id,
      mode: "live",
      external_account_id: resource.id,
      display_name: clip(resource.name, 120),
      account_type: resource.kind,
      status: discovery.ok && credential.token ? "connected" : "needs_attention",
      granted_scopes: exchange.token.scopes,
      capabilities: provider.implemented ?? [],
      token_expires_at: credential.expiresAt,
      last_validated_at: new Date().toISOString(),
      last_error: discovery.ok ? "" : clip(discovery.message, 300),
      connected_by_id: userId,
    });

    const sealed = credential.token
      ? await storeCredential(db, {
          workspaceId,
          connectionId: connection.id,
          provider: provider.id,
          token: credential.token,
          refreshToken: credential.refreshToken,
          expiresAt: credential.expiresAt,
          pageId: credential.pageId,
        })
      : {
          ok: false,
          message: `${provider.label} returned no credential for this account, so it cannot publish yet. Reconnect it.`,
        };
    if (sealed.ok) {
      await db.entities.SocialConnection.update(connection.id, { credential_ref: `vault:${sealed.id}` });
    } else {
      await db.entities.SocialConnection.update(connection.id, {
        status: "needs_attention",
        last_error: clip(sealed.message, 300),
      });
    }
    created.push({ connection_id: connection.id, resource: resource.name });
  }

  return { ok: true, workspace_id: workspaceId, provider: provider.id, connections: created.length, resources: created };
}

export async function listResources(db, userId, { workspaceId, connectionId }) {
  await membershipFor(db, userId, workspaceId);
  const connection = await db.entities.SocialConnection.get(connectionId).catch(() => null);
  if (!connection || connection.workspace_id !== workspaceId) throw new Error("Account not found in this workspace.");

  const provider = providerById(connection.provider);
  if (!provider || provider.mode !== "oauth") throw new Error("Only a live provider account has selectable resources.");
  if (!discoveryImplemented(provider)) {
    throw new Error(`UNVERIFIED: resource discovery for ${provider.label} is not implemented yet.`);
  }

  const credential = await loadCredential(db, { workspaceId, connectionId: connection.id, provider: provider.id });
  if (!credential.ok) throw new Error(credential.message);

  const discovery = await discoverResources({ provider, token: credential.token });
  if (!discovery.ok) throw new Error(discovery.message);
  return {
    resources: discovery.resources.map((r) => ({ id: r.id, name: r.name, kind: r.kind, detail: r.detail })),
    selected: connection.external_account_id ?? "",
  };
}

export async function selectResource(db, user, { workspaceId, connectionId, resourceId }) {
  await membershipFor(db, user.id, workspaceId);
  const connection = await db.entities.SocialConnection.get(connectionId).catch(() => null);
  if (!connection || connection.workspace_id !== workspaceId) throw new Error("Account not found in this workspace.");

  const provider = providerById(connection.provider);
  const credential = await loadCredential(db, { workspaceId, connectionId: connection.id, provider: connection.provider });
  if (!credential.ok) throw new Error(credential.message);

  const discovery = await discoverResources({ provider, token: credential.token });
  if (!discovery.ok) throw new Error(discovery.message);
  const resource = discovery.resources.find((r) => r.id === resourceId);
  if (!resource) throw new Error("That resource is not available to this authorization.");

  if (resource.token) {
    const sealed = await storeCredential(db, {
      workspaceId,
      connectionId: connection.id,
      provider: connection.provider,
      token: resource.token,
      refreshToken: credential.refreshToken,
      expiresAt: credential.expiresAt,
      pageId: resource.page_id ?? "",
    });
    if (sealed.ok) await db.entities.SocialConnection.update(connection.id, { credential_ref: `vault:${sealed.id}` });
  }

  const updated = await db.entities.SocialConnection.update(connection.id, {
    external_account_id: resource.id,
    display_name: clip(resource.name, 120),
    account_type: resource.kind,
    status: "connected",
    last_error: "",
    last_validated_at: new Date().toISOString(),
  });
  await audit(db, user, workspaceId, "provider.resource_selected", "SocialConnection", connection.id, resource.kind);
  return { id: updated.id, display_name: updated.display_name, account_type: updated.account_type };
}

/**
 * Attaches a discovered account to a brand. Both records must belong to the same
 * workspace, so a brand id from another tenant is refused rather than stored.
 */
export async function assignConnectionBrand(db, user, { workspaceId, connectionId, brandId }) {
  await membershipFor(db, user.id, workspaceId);
  const connection = await db.entities.SocialConnection.get(connectionId).catch(() => null);
  if (!connection || connection.workspace_id !== workspaceId) throw new Error("Account not found in this workspace.");

  if (brandId) {
    const brand = await db.entities.Brand.get(brandId).catch(() => null);
    if (!brand || brand.workspace_id !== workspaceId) throw new Error("Brand not found in this workspace.");
  }

  const updated = await db.entities.SocialConnection.update(connectionId, { brand_id: brandId ?? "" });
  await audit(db, user, workspaceId, "provider.brand_assigned", "SocialConnection", connectionId, brandId ?? "");
  return { id: updated.id, brand_id: updated.brand_id ?? "" };
}

export async function revokeConnection(db, user, { workspaceId, connectionId }) {
  await membershipFor(db, user.id, workspaceId);
  const connection = await db.entities.SocialConnection.get(connectionId).catch(() => null);
  if (!connection || connection.workspace_id !== workspaceId) throw new Error("Account not found in this workspace.");

  const provider = providerById(connection.provider);
  const credential = await loadCredential(db, { workspaceId, connectionId: connection.id, provider: connection.provider });
  let providerRevoked = false;
  if (credential.ok && provider?.oauth) {
    const credentials = credentialsFor(provider);
    const result = await revokeAccessToken({
      provider,
      clientId: credentials.clientId,
      clientSecret: credentials.clientSecret,
      token: credential.token,
    });
    providerRevoked = !!result.ok && !result.skipped;
  }

  const local = await revokeCredential(db, { workspaceId, connectionId: connection.id });
  await db.entities.SocialConnection.update(connection.id, {
    status: "disconnected",
    credential_ref: "",
    last_error: "",
    last_validated_at: new Date().toISOString(),
  });
  await audit(db, user, workspaceId, "provider.revoked", "SocialConnection", connection.id, provider?.id ?? "");

  return { revoked_entries: local.revoked, provider_revoked: providerRevoked };
}
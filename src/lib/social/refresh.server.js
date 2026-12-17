import { secrets } from "@/lib/local/secrets.server";
import { audit, clip } from "@/lib/workspace.server";
import { safeNotify } from "@/lib/notifications.server";
import { META_GRAPH_URL, providerById } from "./providers";
import { loadCredential, storeCredential } from "./vault.server";

/**
 * Unattended credential renewal.
 *
 * Meta is the reason this file distinguishes token types instead of having one "refresh".
 * Meta's own guide (Facebook Login → "Long-lived access tokens") is explicit:
 *
 *  - `fb_exchange_token` is a USER-token grant: it turns a short-lived user token into a
 *    long-lived user token (~60 days). It is not a Page-token operation.
 *  - A Page token obtained from a long-lived user token "does not have an expiration
 *    date" and is invalidated only when the user token is revoked, the password changes,
 *    or the person loses their role on the Page. It is therefore re-derived, never
 *    exchanged.
 *  - The long-lived user token cannot be extended. After ~60 days the person must
 *    reauthorize, and that is reported rather than faked.
 *
 * Two invariants hold here:
 *  - Only one worker renews a given credential. The claim is a conditional write, so a
 *    second worker is refused rather than racing a rotating token.
 *  - A failed renewal never touches the stored credential. The old token stays sealed
 *    and usable until the provider actually rejects it.
 */

const CLAIM_MS = 60_000;
const REFRESH_WINDOW_MS = 10 * 60_000;
const FAILURES_BEFORE_REAUTH = 2;

export function refreshCapability(provider) {
  const kind = provider?.oauth?.refresh ?? null;
  return {
    kind,
    supported: kind === "page_token_rederive" || kind === "refresh_token",
    // Meta: re-derive the Page credential from the stored long-lived user token.
    // Others: standard refresh_token grant.
    note:
      kind === "page_token_rederive"
        ? "Meta issues no refresh token. The Page credential is re-derived from the stored long-lived user token; when that user token ends, the account must be reauthorized."
        : kind === "refresh_token"
          ? "Renewed with the provider's refresh token grant."
          : "This provider documents no renewal, so the account must be reauthorized when it expires.",
  };
}

/**
 * Turns a token inspection into a decision, keeping the distinctions Meta documents apart:
 * token validity, the separate data-access window, granted permissions, and Page ownership.
 *
 * Pure and network-free, so it can be exercised deterministically: the caller supplies the
 * inspection result. A missing Page in the granular scopes means the person lost their role
 * on that Page — which is the only thing that invalidates a Page token besides the user
 * token ending — so it is reported as a reauthorization requirement, not a retry.
 */
export function assessMetaCredential({ inspection, requiredScopes = [], pageId = "" }) {
  if (!inspection?.ok) {
    return {
      state: "unknown",
      code: inspection?.code ?? "inspect_failed",
      reasons: [inspection?.message ?? "The token could not be inspected."],
    };
  }

  if (!inspection.valid) {
    return { state: "reauth_required", code: "invalid_token", reasons: ["Meta reports the token as invalid or revoked."] };
  }
  if (inspection.dataAccessExpiresInMs && inspection.dataAccessExpiresInMs <= 0) {
    return {
      state: "reauth_required",
      code: "data_access_expired",
      reasons: ["The authorized data-access window has ended, which no renewal can extend."],
    };
  }
  if (inspection.expiresInMs && inspection.expiresInMs <= 0) {
    return { state: "reauth_required", code: "token_expired", reasons: ["The token itself has expired."] };
  }

  if (pageId) {
    const granular = Array.isArray(inspection.granularScopes) ? inspection.granularScopes : [];
    const carriesPage =
      granular.length === 0 ||
      granular.some((entry) => (entry?.target_ids ?? []).map(String).includes(String(pageId)));
    if (!carriesPage) {
      return {
        state: "reauth_required",
        code: "page_role_lost",
        reasons: ["The authorized account no longer holds a role on this Page."],
      };
    }
  }

  const missing = requiredScopes.filter((scope) => !(inspection.scopes ?? []).includes(scope));
  if (missing.length) {
    return {
      state: "insufficient_permissions",
      code: "missing_scopes",
      reasons: [`The authorization is missing: ${missing.join(", ")}`],
      missing,
    };
  }

  return { state: "valid", code: "ok", reasons: [], missing: [] };
}

const claimValue = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}`).replace(/-/g, "").slice(0, 12);

export async function claimRefresh(db, connection, token, now) {
  const result = await db.entities.SocialConnection.updateMany(
    {
      id: connection.id,
      workspace_id: connection.workspace_id,
      // An absent field reads as null on this platform and `$exists: false` never
      // matches, so an unclaimed row is either empty, null, or holds an expired claim.
      $or: [
        { refresh_claim_expires_at: "" },
        { refresh_claim_expires_at: null },
        { refresh_claim_expires_at: { $lt: now.toISOString() } },
      ],
    },
    {
      $set: {
        refresh_claim_token: token,
        refresh_claim_expires_at: new Date(now.getTime() + CLAIM_MS).toISOString(),
      },
    },
  );
  return !!result?.updated;
}

const release = (db, connection, token, patch = {}) =>
  db.entities.SocialConnection.updateMany(
    { id: connection.id, refresh_claim_token: token },
    { $set: { refresh_claim_token: "", refresh_claim_expires_at: "", ...patch } },
  );

/** Tells the customer once that a reconnect is needed, and says scheduled posts are kept. */
async function requestReauthorization(db, connection, reason) {
  const now = new Date().toISOString();
  await db.entities.SocialConnection.update(connection.id, {
    status: "needs_attention",
    reauth_required_at: now,
    last_error: clip(reason, 300),
    last_validated_at: now,
  });

  await safeNotify(db, {
    workspaceId: connection.workspace_id,
    type: "reconnection_required",
    title: "A social account must be reconnected",
    body: `${connection.display_name || connection.provider} can no longer publish: ${clip(reason, 140)} Scheduled posts are kept and will not be lost.`,
    entityType: "SocialConnection",
    entityId: connection.id,
    dedupeKey: `reauth:${connection.id}:${now.slice(0, 10)}`,
  });
}

/**
 * Re-derives one Page access token from a long-lived user token — the derivation Meta
 * documents (`GET /me/accounts`). The Page is matched by id, so a Page the person has
 * lost access to is reported instead of silently resolving to a different Page.
 */
export async function rederivePageToken({ userToken, pageId, fetchImpl = fetch }) {
  if (!userToken) {
    return { ok: false, code: "reauth_required", message: "The stored Meta authorization has no long-lived user token, so the Page credential cannot be re-derived." };
  }
  if (!pageId) {
    return { ok: false, code: "reauth_required", message: "This account has no recorded Page id, so its credential cannot be re-derived. Reconnect it." };
  }

  let response;
  try {
    response = await fetchImpl(
      `${META_GRAPH_URL}/me/accounts?fields=id,name,access_token&limit=100&access_token=${encodeURIComponent(userToken)}`,
    );
  } catch {
    return { ok: false, code: "refresh_unreachable", message: "Meta could not be reached to re-derive the Page credential." };
  }

  const payload = await response.json().catch(() => null);
  if (!response.ok || payload?.error) {
    const code = payload?.error?.code;
    const message = clip(payload?.error?.message, 200) || `Meta refused the Page listing (HTTP ${response.status}).`;
    // 190 = invalid/expired token, 102 = invalid session: only reauthorization helps.
    if (code === 190 || code === 102 || response.status === 401) {
      return { ok: false, code: "reauth_required", message };
    }
    return { ok: false, code: "refresh_failed", message };
  }

  const rows = Array.isArray(payload?.data) ? payload.data : [];
  const match = rows.find((row) => String(row.id) === String(pageId));
  if (!match?.access_token) {
    return {
      ok: false,
      code: "reauth_required",
      message: "This Page is no longer available to the authorized account. Reconnect it to continue publishing.",
    };
  }

  // A Page token has no expiry of its own; the user token's deadline stays the clock.
  return { ok: true, token: String(match.access_token) };
}

async function exchange({ kind, provider, token, refreshToken, fetchImpl = fetch }) {
  const clientId = secrets.get(provider?.oauth?.client_id_secret ?? "") ?? "";
  const clientSecret = secrets.get(provider?.oauth?.client_secret_secret ?? "") ?? "";

  if (kind === "refresh_token") {
    if (!refreshToken) return { ok: false, code: "reauth_required", message: "The provider issued no refresh token for this account." };
    const response = await fetchImpl(provider.oauth.token_url, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
        client_id: clientId,
        client_secret: clientSecret,
      }).toString(),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.access_token) {
      return { ok: false, code: "refresh_failed", message: clip(payload?.error_description ?? payload?.error, 200) || `The provider refused the refresh (HTTP ${response.status}).` };
    }
    return {
      ok: true,
      token: payload.access_token,
      refreshToken: payload.refresh_token ?? refreshToken,
      expiresAt: payload.expires_in ? new Date(Date.now() + Number(payload.expires_in) * 1000).toISOString() : "",
    };
  }

  // Deliberately no fb_exchange_token branch: that grant applies to user tokens, and a
  // Page token sent to it is an unsupported call, not a renewal.
  return { ok: false, code: "reauth_required", message: "This provider documents no token renewal." };
}

/**
 * Returns a credential that is valid now, renewing it first when it is close to expiry.
 * Never throws for a renewal problem: the caller decides what the job becomes.
 */
export async function ensureFreshCredential({ db, workspaceId, connection, user, now = new Date(), fetchImpl }) {
  // A simulation account holds no credential at all. Asking the vault for one would
  // refuse a delivery that is meant to be simulated, so renewal is skipped entirely.
  if (!connection || connection.mode !== "live") {
    return { ok: true, credential: null, renewed: false, skipped: "no_live_credential" };
  }

  const provider = providerById(connection?.provider);
  const capability = refreshCapability(provider);
  const fetchFor = fetchImpl ?? (typeof fetch === "function" ? fetch : undefined);
  const load = () => loadCredential(db, { workspaceId, connectionId: connection?.id, provider: connection?.provider });

  if (capability.kind === "page_token_rederive") {
    // `token_expires_at` carries the LONG-LIVED USER token's deadline for Meta accounts:
    // the Page token has no expiry of its own, so this is the only clock that matters.
    const userExpiry = connection?.token_expires_at ? new Date(connection.token_expires_at).getTime() : 0;
    if (userExpiry && userExpiry - now.getTime() < REFRESH_WINDOW_MS) {
      const reason = "The Meta authorization reached the end of its validity (about 60 days). Reconnect the account to keep publishing.";
      await requestReauthorization(db, connection, reason);
      return { ok: false, code: "reauth_required", message: reason };
    }

    // A healthy account needs no work: the Page token is used as stored.
    const stale = connection.status === "expired" || connection.status === "error";
    if (!stale) {
      const loaded = await load();
      if (!loaded.ok) return { ok: false, code: loaded.code, message: loaded.message };
      return { ok: true, credential: loaded, renewed: false };
    }
  } else {
    const expiresAt = connection?.token_expires_at ? new Date(connection.token_expires_at).getTime() : 0;
    const needsRenewal = expiresAt > 0 && expiresAt - now.getTime() < REFRESH_WINDOW_MS;

    // Nothing to renew: the stored credential is used as it is.
    if (!needsRenewal) {
      const loaded = await load();
      if (!loaded.ok) return { ok: false, code: loaded.code, message: loaded.message };
      return { ok: true, credential: loaded, renewed: false };
    }

    // A provider that documents no renewal is asked for a reauthorization instead of
    // being asked for a refresh token it does not issue.
    if (!capability.supported) {
      await requestReauthorization(db, connection, capability.note);
      return { ok: false, code: "reauth_required", message: capability.note };
    }
  }

  const token = claimValue();
  if (!(await claimRefresh(db, connection, token, now))) {
    // Another worker owns the renewal. Publishing waits rather than using a token that
    // is about to be replaced.
    return { ok: false, code: "refresh_in_progress", message: "This account's authorization is being renewed right now. The post will go out on the next run." };
  }

  const loaded = await load();
  if (!loaded.ok) {
    await release(db, connection, token);
    return { ok: false, code: loaded.code, message: loaded.message };
  }

  let result;
  try {
    if (capability.kind === "page_token_rederive") {
      const rederived = await rederivePageToken({
        userToken: loaded.refreshToken,
        pageId: loaded.pageId,
        fetchImpl: fetchFor,
      });
      // The user token's deadline is preserved: re-deriving a Page token does not extend
      // the authorization that produced it.
      result = rederived.ok
        ? { ok: true, token: rederived.token, refreshToken: loaded.refreshToken, expiresAt: connection.token_expires_at ?? "" }
        : rederived;
    } else {
      result = await exchange({
        kind: capability.kind,
        provider,
        token: loaded.token,
        refreshToken: loaded.refreshToken,
        fetchImpl: fetchFor,
      });
    }
  } catch (error) {
    result = { ok: false, code: "refresh_failed", message: clip(error?.message, 200) || "The renewal request failed." };
  }

  if (!result.ok) {
    const failures = (Number(connection.refresh_failure_count) || 0) + 1;
    await release(db, connection, token, { refresh_failure_count: failures, last_error: clip(result.message, 300) });
    if (result.code === "reauth_required" || failures >= FAILURES_BEFORE_REAUTH) {
      await requestReauthorization(db, connection, result.message);
    }
    return { ok: false, code: result.code, message: result.message };
  }

  // Seal the new token first. Only a successful write replaces the old one, so a failure
  // here leaves the previous credential intact rather than half-rotated.
  const sealed = await storeCredential(db, {
    workspaceId,
    connectionId: connection.id,
    provider: connection.provider,
    token: result.token,
    refreshToken: result.refreshToken,
    expiresAt: result.expiresAt,
    pageId: loaded.pageId,
  });
  if (!sealed.ok) {
    await release(db, connection, token, { last_error: clip(sealed.message, 300) });
    return { ok: false, code: sealed.code ?? "vault_write_failed", message: sealed.message };
  }

  const renewedAt = new Date().toISOString();
  await release(db, connection, token, {
    credential_ref: `vault:${sealed.id}`,
    token_expires_at: result.expiresAt,
    last_refresh_at: renewedAt,
    refresh_failure_count: 0,
    last_error: "",
    status: "connected",
    reauth_required_at: "",
  });
  await audit(db, user, workspaceId, "provider.token_refreshed", "SocialConnection", connection.id, capability.kind);

  return {
    ok: true,
    renewed: true,
    credential: { ...loaded, token: result.token, refreshToken: result.refreshToken, expiresAt: result.expiresAt },
  };
}
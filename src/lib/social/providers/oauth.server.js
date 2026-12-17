import { META_GRAPH_URL, PROVIDER_STATES, providerById } from "../providers";

/**
 * Provider OAuth mechanics — pure functions over a provider's declarative config.
 *
 * Nothing here holds or reads a secret: the client id, client secret and state key
 * are passed in by the caller (provider-fns), which reads them from app secrets on
 * the server. `fetchImpl` is injectable so the mechanics can be exercised with a
 * deterministic double instead of the network.
 *
 * Nothing in this file is verified against a live provider yet: every provider is
 * declared `verified: false` in the catalogue and the readiness matrix says so.
 */

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const base64url = (bytes) => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

const fromBase64url = (value) => {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

const randomBytes = (length) => {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
};

const hmacKey = (secret) => crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

/** PKCE S256. A provider that requires PKCE refuses a flow without it. */
export async function createPkce() {
  const verifier = base64url(randomBytes(48));
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(verifier));
  return { verifier, challenge: base64url(new Uint8Array(digest)), method: "S256" };
}

/**
 * A signed, expiring, single-use state value. The signature makes the payload
 * tamper-evident; the nonce is stored server-side and consumed once, which is what
 * stops a callback from being replayed.
 */
export async function signState(payload, secret) {
  if (!secret) return { ok: false, code: "state_secret_missing", message: "No OAuth state signing secret is configured." };
  const body = base64url(encoder.encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(body));
  return { ok: true, state: `${body}.${base64url(new Uint8Array(signature))}` };
}

export async function verifyState(state, secret, { now = Date.now(), maxAgeMs = 10 * 60_000 } = {}) {
  if (!secret) return { ok: false, code: "state_secret_missing", message: "No OAuth state signing secret is configured." };
  const [body, signature] = String(state ?? "").split(".");
  if (!body || !signature) return { ok: false, code: "state_malformed", message: "The authorization state is malformed." };

  const valid = await crypto.subtle.verify("HMAC", await hmacKey(secret), fromBase64url(signature), encoder.encode(body));
  if (!valid) return { ok: false, code: "state_invalid", message: "The authorization state signature is not valid." };

  let payload;
  try {
    payload = JSON.parse(decoder.decode(fromBase64url(body)));
  } catch {
    return { ok: false, code: "state_malformed", message: "The authorization state is malformed." };
  }
  if (!payload?.exp || Number(payload.exp) < now) {
    return { ok: false, code: "state_expired", message: "The authorization request expired. Start again." };
  }
  if (Number(payload.exp) - now > maxAgeMs) {
    return { ok: false, code: "state_expired", message: "The authorization request is outside its validity window." };
  }
  return { ok: true, payload };
}

/**
 * Builds the provider's authorization URL. Returns a typed refusal when the provider
 * needs something the caller could not supply (PKCE, a client id, a callback URL).
 */
export function buildAuthorizeUrl({ provider, clientId, redirectUri, state, codeChallenge, extra }) {
  const oauth = provider?.oauth;
  if (!provider || !oauth) return { ok: false, code: "unknown_provider", message: "The provider is not registered." };
  if (!clientId) return { ok: false, code: "configuration_required", message: `No OAuth client id is configured for ${provider.label}.` };
  if (!redirectUri) return { ok: false, code: "configuration_required", message: "No OAuth callback URL is configured." };
  if (oauth.pkce === "required" && !codeChallenge) {
    return { ok: false, code: "pkce_required", message: `${provider.label} requires PKCE, and no challenge was produced.` };
  }

  const url = new URL(oauth.authorize_url);
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", (provider.requiredScopes ?? []).join(" "));
  url.searchParams.set("state", state);
  if (codeChallenge) {
    url.searchParams.set("code_challenge", codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
  }
  for (const [key, value] of Object.entries(extra ?? {})) url.searchParams.set(key, value);
  return { ok: true, url: url.toString() };
}

const parseToken = (body) => ({
  access_token: body?.access_token ?? "",
  refresh_token: body?.refresh_token ?? "",
  expires_in: Number(body?.expires_in) || 0,
  scopes: String(body?.scope ?? "").split(/[\s,]+/).filter(Boolean),
});

const expiresAtFrom = (expiresIn, now = Date.now()) => (expiresIn ? new Date(now + expiresIn * 1000).toISOString() : "");

/** Token exchange. The response body is parsed, never logged. */
export async function exchangeCode({ provider, clientId, clientSecret, code, redirectUri, codeVerifier, fetchImpl = fetch, now = Date.now() }) {
  const oauth = provider?.oauth;
  if (!oauth) return { ok: false, code: "unknown_provider", message: "The provider is not registered." };
  if (!clientId || !clientSecret) {
    return { ok: false, code: "configuration_required", message: `No OAuth application is configured for ${provider.label}.` };
  }
  if (!code) return { ok: false, code: "callback_missing_code", message: "The callback carried no authorization code." };

  const form = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: clientId,
    client_secret: clientSecret,
  });
  if (codeVerifier) form.set("code_verifier", codeVerifier);

  try {
    const response = await fetchImpl(oauth.token_url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: form.toString(),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.access_token) {
      return { ok: false, code: "token_exchange_failed", message: `The provider refused the token exchange (HTTP ${response.status}).` };
    }
    const token = parseToken(body);
    return { ok: true, token: { ...token, expiresAt: expiresAtFrom(token.expires_in, now) } };
  } catch {
    return { ok: false, code: "token_exchange_unreachable", message: "The provider could not be reached for the token exchange." };
  }
}

/**
 * Turns a short-lived Meta USER token into a long-lived USER token.
 *
 * This is the only place `fb_exchange_token` is used, and it is used on a user token —
 * never on a Page token, which Meta does not accept for this grant. The long-lived user
 * token is what makes Page discovery (and later Page-token re-derivation) possible.
 */
export async function exchangeForLongLivedUserToken({ provider, clientId, clientSecret, token, fetchImpl = fetch, now = Date.now() }) {
  if (!clientId || !clientSecret) {
    return { ok: false, code: "configuration_required", message: `No OAuth application is configured for ${provider?.label ?? "this provider"}.` };
  }
  if (!token) return { ok: false, code: "missing_token", message: "There is no user token to exchange." };

  const url =
    `${META_GRAPH_URL}/oauth/access_token?grant_type=fb_exchange_token` +
    `&client_id=${encodeURIComponent(clientId)}` +
    `&client_secret=${encodeURIComponent(clientSecret)}` +
    `&fb_exchange_token=${encodeURIComponent(token)}`;

  try {
    const response = await fetchImpl(url);
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.access_token) {
      return {
        ok: false,
        code: "long_lived_exchange_failed",
        message: `Meta refused the long-lived token exchange (HTTP ${response.status}).`,
      };
    }
    const expiresIn = Number(body.expires_in) || 0;
    return { ok: true, token: String(body.access_token), expiresAt: expiresAtFrom(expiresIn, now) };
  } catch {
    return { ok: false, code: "long_lived_exchange_unreachable", message: "Meta could not be reached for the long-lived token exchange." };
  }
}

export async function refreshAccessToken({ provider, clientId, clientSecret, refreshToken, fetchImpl = fetch, now = Date.now() }) {
  const oauth = provider?.oauth;
  if (!oauth) return { ok: false, code: "unknown_provider", message: "The provider is not registered." };
  if (!refreshToken) return { ok: false, code: "no_refresh_token", message: "This authorization has no refresh token." };
  if (!clientId || !clientSecret) {
    return { ok: false, code: "configuration_required", message: `No OAuth application is configured for ${provider.label}.` };
  }

  const form = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: clientId,
    client_secret: clientSecret,
  });

  try {
    const response = await fetchImpl(oauth.token_url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: form.toString(),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.access_token) {
      return { ok: false, code: "refresh_failed", message: `The provider refused the refresh (HTTP ${response.status}).` };
    }
    const token = parseToken(body);
    return { ok: true, token: { ...token, refreshToken: token.refresh_token || refreshToken, expiresAt: expiresAtFrom(token.expires_in, now) } };
  } catch {
    return { ok: false, code: "refresh_unreachable", message: "The provider could not be reached to refresh the authorization." };
  }
}

/** Revocation is best-effort: the local credential is revoked regardless. */
export async function revokeAccessToken({ provider, clientId, clientSecret, token, fetchImpl = fetch }) {
  const oauth = provider?.oauth;
  if (!oauth?.revoke_url) return { ok: true, skipped: true };
  const form = new URLSearchParams({ token, client_id: clientId ?? "", client_secret: clientSecret ?? "" });
  try {
    const response = await fetchImpl(oauth.revoke_url, { method: "POST", body: form.toString() });
    return { ok: response.ok, skipped: false };
  } catch {
    return { ok: false, skipped: false };
  }
}

/**
 * Resource discovery: one authorization, several eligible pages/channels/organizations.
 *
 * This is why a connection is not created per authorization. A single Meta
 * authorization exposes every Page the user manages; LinkedIn exposes the member
 * profile plus every organization they administer. Each discovered resource becomes
 * its own connection that shares the same authorization.
 */
const DISCOVERY = {
  async facebook_pages({ token, fetchImpl }) {
    const url = `${META_GRAPH_URL}/me/accounts?fields=id,name,category,access_token&limit=100&access_token=${encodeURIComponent(token)}`;
    const response = await fetchImpl(url);
    if (!response.ok) return { ok: false, code: "discovery_failed", message: `The provider refused the page listing (HTTP ${response.status}).` };
    const body = await response.json();
    const rows = Array.isArray(body?.data) ? body.data : [];
    return {
      ok: true,
      resources: rows.map((row) => ({
        id: String(row.id),
        name: String(row.name ?? row.id),
        kind: "page",
        detail: String(row.category ?? ""),
        // The Page's own credential, derived by Meta from the long-lived user token that
        // made this call. `page_id` is kept so the token can be re-derived later.
        token: String(row.access_token ?? ""),
        page_id: String(row.id),
      })),
    };
  },

  async instagram_professional({ token, fetchImpl }) {
    // Instagram accounts are discovered through the Pages the user manages: this is the
    // Facebook Login flow, where an Instagram professional account is linked to a Page.
    // The separate Instagram Login flow does not need a Page and is not implemented here.
    // `access_token` is the linked Page's token: publishing to an Instagram professional
    // account is done with the Page credential, not with the user token.
    const url = `${META_GRAPH_URL}/me/accounts?fields=id,name,access_token,instagram_business_account{id,username}&limit=100&access_token=${encodeURIComponent(token)}`;
    const response = await fetchImpl(url);
    if (!response.ok) return { ok: false, code: "discovery_failed", message: `The provider refused the account listing (HTTP ${response.status}).` };
    const body = await response.json();
    const rows = Array.isArray(body?.data) ? body.data : [];
    return {
      ok: true,
      resources: rows
        .filter((row) => row?.instagram_business_account?.id)
        .map((row) => ({
          id: String(row.instagram_business_account.id),
          name: String(row.instagram_business_account.username ?? row.instagram_business_account.id),
          kind: "instagram_business",
          detail: `Linked to page ${row.name ?? row.id}`,
          // The linked Page's credential, and the Page it belongs to: an Instagram post
          // is published with the Page token, and re-deriving it needs the Page id.
          token: String(row.access_token ?? ""),
          page_id: String(row.id),
        })),
    };
  },

  async linkedin_resources({ token, fetchImpl }) {
    const headers = { Authorization: `Bearer ${token}`, "X-Restli-Protocol-Version": "2.0.0" };
    const [me, acls] = await Promise.all([
      fetchImpl("https://api.linkedin.com/v2/me?projection=(id,localizedFirstName,localizedLastName)", { headers }),
      fetchImpl("https://api.linkedin.com/v2/organizationAcls?q=roleAssignee&projection=(elements*(organization~(id,localizedName)))", { headers }),
    ]);
    if (!me.ok) return { ok: false, code: "discovery_failed", message: `The provider refused the profile lookup (HTTP ${me.status}).` };

    const profile = await me.json().catch(() => ({}));
    const resources = [
      {
        id: String(profile?.id ?? "me"),
        name: [profile?.localizedFirstName, profile?.localizedLastName].filter(Boolean).join(" ") || "LinkedIn member",
        kind: "profile",
        detail: "Personal profile",
        token: "",
      },
    ];

    if (acls.ok) {
      const body = await acls.json().catch(() => ({}));
      for (const element of Array.isArray(body?.elements) ? body.elements : []) {
        const org = element?.organization ?? "";
        const id = String(org).split(":").pop();
        if (!id) continue;
        resources.push({
          id,
          name: String(element?.["organization~"]?.localizedName ?? id),
          kind: "organization",
          detail: "Company page",
          token: "",
        });
      }
    }
    return { ok: true, resources };
  },
};

/** True when this provider has a written discovery routine. */
/**
 * Documented token introspection (Graph API `GET /debug_token`).
 *
 * This asks what a token *is* instead of assuming it: whether it is valid, which app
 * issued it, the user it belongs to, the permissions actually granted, the per-object
 * granular permissions, and the two independent deadlines Meta reports — the token's own
 * `expires_at` and the separate `data_access_expires_at`, which can end first and is not
 * extended by deriving anything from the token.
 *
 * The app access token is assembled from the app's own id and secret in memory. The user
 * token appears only in the query string of this one request; it is never logged, never
 * put in an error message, and never returned by this function.
 */
export async function inspectToken({ token, clientId, clientSecret, fetchImpl = fetch, now = Date.now() }) {
  if (!token) return { ok: false, code: "missing_token", message: "There is no access token to inspect." };
  if (!clientId || !clientSecret) {
    return { ok: false, code: "app_credentials_missing", message: "The app id and secret are needed to inspect a token." };
  }

  const appToken = `${clientId}|${clientSecret}`;
  let response;
  try {
    response = await fetchImpl(
      `${META_GRAPH_URL}/debug_token?input_token=${encodeURIComponent(token)}&access_token=${encodeURIComponent(appToken)}`,
    );
  } catch {
    return { ok: false, code: "inspect_unreachable", message: "Meta could not be reached to inspect the token." };
  }

  const payload = await response.json().catch(() => null);
  const data = payload?.data;
  if (!response.ok || !data) {
    return { ok: false, code: "inspect_failed", message: `Meta refused the token inspection (HTTP ${response.status}).` };
  }

  const toIso = (seconds) => (Number(seconds) > 0 ? new Date(Number(seconds) * 1000).toISOString() : "");
  const expiresAt = toIso(data.expires_at);
  const dataAccessExpiresAt = toIso(data.data_access_expires_at);

  return {
    ok: true,
    valid: data.is_valid === true,
    type: String(data.type ?? ""),
    appId: String(data.app_id ?? ""),
    userId: String(data.user_id ?? ""),
    scopes: Array.isArray(data.scopes) ? data.scopes : [],
    granularScopes: Array.isArray(data.granular_scopes) ? data.granular_scopes : [],
    expiresAt,
    dataAccessExpiresAt,
    expiresInMs: expiresAt ? new Date(expiresAt).getTime() - now : 0,
    dataAccessExpiresInMs: dataAccessExpiresAt ? new Date(dataAccessExpiresAt).getTime() - now : 0,
    error: String(data.error?.message ?? ""),
  };
}

export const discoveryImplemented = (provider) => !!DISCOVERY[provider?.oauth?.discovery];

export async function discoverResources({ provider, token, fetchImpl = fetch }) {
  const routine = DISCOVERY[provider?.oauth?.discovery];
  if (!routine) {
    return {
      ok: false,
      code: "discovery_not_implemented",
      message: `Resource discovery for ${provider?.label ?? "this provider"} is not implemented yet.`,
    };
  }
  if (!token) return { ok: false, code: "missing_token", message: "No access token is available for discovery." };
  try {
    return await routine({ token, fetchImpl });
  } catch {
    return { ok: false, code: "discovery_unreachable", message: "The provider could not be reached for resource discovery." };
  }
}

/** The readiness state a provider's OAuth adapter is in, given the configured parts. */
export function oauthReadinessState(provider, { clientId, clientSecret, stateSecret, vaultConfigured, callbackUrl }) {
  if (!provider || provider.mode === "simulation") return PROVIDER_STATES.READY;
  const missing = [];
  if (!clientId) missing.push(provider.oauth?.client_id_secret ?? "client id");
  if (!clientSecret) missing.push(provider.oauth?.client_secret_secret ?? "client secret");
  if (!stateSecret) missing.push("OAUTH_STATE_SECRET");
  if (!vaultConfigured) missing.push("CREDENTIAL_VAULT_KEY");
  if (!callbackUrl) missing.push("OAUTH_REDIRECT_URI");
  if (missing.length) return { state: PROVIDER_STATES.CONFIGURATION_REQUIRED, missing };
  if (!discoveryImplemented(provider)) return { state: PROVIDER_STATES.UNVERIFIED, missing: [] };
  return { state: PROVIDER_STATES.UNVERIFIED, missing: [] };
}

/** Convenience for callers that only have a provider id. */
export const providerOrNull = (id) => providerById(id) ?? null;
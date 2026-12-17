import { secrets } from "@/lib/local/secrets.server";
import { clip } from "@/lib/workspace.server";
import { providerById } from "./providers";
import { inspectToken } from "./providers/oauth.server";
import { assessMetaCredential } from "./refresh.server";
import { resolveCredential } from "./credentials.server";

/**
 * Credential verification for a connected account.
 *
 * "Validate" used to answer only for simulation accounts. This asks the provider what the
 * stored credential actually is (`GET /debug_token`), then decides with the pure assessment
 * in refresh.server.js, keeping Meta's distinctions apart: token validity, the separate
 * data-access window, granted permissions and Page ownership.
 *
 * Nothing secret leaves this module: the token goes into one request, the app access token
 * is assembled in memory, and the browser receives only a verdict.
 */

const META_PROVIDERS = ["facebook", "instagram"];

const appCredentials = (provider) => ({
  clientId: secrets.get(provider?.oauth?.client_id_secret ?? "") ?? "",
  clientSecret: secrets.get(provider?.oauth?.client_secret_secret ?? "") ?? "",
});

const refusal = (code, message, now) => ({
  ok: false,
  code,
  state: "unknown",
  message,
  checked_at: now.toISOString(),
  source: "none",
  expires_at: "",
  data_access_expires_at: "",
  granted_scopes: [],
  missing_scopes: [],
});

/**
 * Returns `{ patch, verification }`.
 * `patch` is the connection update to write, or null when the stored state must be left
 * alone (an unreachable inspection is not evidence about the credential).
 */
export async function verifyConnectionCredential({ db, connection, workspaceId, user, now = new Date() }) {
  const provider = providerById(connection?.provider);
  if (!provider) {
    return { patch: null, verification: refusal("unknown_provider", "This account's provider is not registered.", now) };
  }
  if (!META_PROVIDERS.includes(provider.id)) {
    return {
      patch: null,
      verification: refusal(
        "introspection_not_implemented",
        `Credential verification for ${provider.label} is not implemented yet. The stored authorization has not been checked against the provider.`,
        now,
      ),
    };
  }

  const resolved = await resolveCredential({ db, connection, workspaceId, user, now });
  if (!resolved.ok) {
    return { patch: null, verification: refusal(resolved.code, resolved.message, now) };
  }

  const { clientId, clientSecret } = appCredentials(provider);
  const inspection = await inspectToken({
    token: resolved.token,
    clientId,
    clientSecret,
    now: now.getTime(),
  });

  const assessment = assessMetaCredential({
    inspection,
    requiredScopes: provider.requiredScopes ?? [],
    pageId: connection.external_account_id ?? "",
  });

  const checkedAt = now.toISOString();
  return {
    patch: verificationPatch({ assessment, inspection, connection, checkedAt }),
    verification: buildVerification({ assessment, inspection, checkedAt }),
  };
}

/** The browser-safe verdict. Contains no token, no app secret and no credential reference. */
export function buildVerification({ assessment, inspection, checkedAt }) {
  return {
    ok: assessment.state === "valid",
    code: assessment.code,
    state: assessment.state,
    message: assessment.reasons.join(" ") || "The provider confirms this authorization is valid.",
    checked_at: checkedAt,
    source: inspection?.ok ? "graph_debug_token" : "none",
    expires_at: inspection?.expiresAt ?? "",
    data_access_expires_at: inspection?.dataAccessExpiresAt ?? "",
    granted_scopes: Array.isArray(inspection?.scopes) ? inspection.scopes.slice(0, 20) : [],
    missing_scopes: assessment.missing ?? [],
  };
}

/**
 * Maps a verdict onto the stored connection. An `unknown` verdict (the provider could not be
 * reached) never changes the status: a failed inspection is not evidence about the
 * credential, so the account is not downgraded on a network error.
 */
export function verificationPatch({ assessment, inspection, connection, checkedAt }) {
  const message = clip((assessment.reasons ?? []).join(" "), 300);
  if (assessment.state === "valid") {
    return {
      status: "connected",
      last_validated_at: checkedAt,
      last_error: "",
      reauth_required_at: "",
      // Meta's own expiry, not a locally invented one.
      token_expires_at: inspection?.expiresAt || connection.token_expires_at || "",
    };
  }
  if (assessment.state === "reauth_required") {
    return {
      status: "expired",
      last_validated_at: checkedAt,
      last_error: message,
      reauth_required_at: checkedAt,
    };
  }
  if (assessment.state === "insufficient_permissions") {
    return { status: "needs_attention", last_validated_at: checkedAt, last_error: message };
  }
  return { last_error: message };
}
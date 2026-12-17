import { clip } from "@/lib/workspace.server";
import { providerById } from "./providers";
import { loadCredential, vaultStatus } from "./vault.server";

/**
 * Server-only credential resolution for social connections.
 *
 * Adapters never touch storage: they ask this resolver for a usable credential and
 * receive either a handle or a typed refusal. The resolver is the single place that
 * knows how a credential is obtained, so a provider adapter cannot accidentally
 * depend on one storage strategy.
 *
 * Strategies
 *  - simulation      No credential exists and none is invented.
 *  - base44_app_user A workspace-registered OAuth app, one token per app user,
 *                    read with `connectors.getCurrentAppUserConnection(connectorId)`.
 *                    Requires a request that carries that app user, so it cannot be
 *                    resolved during unattended background execution.
 *  - base44_shared   A shared token for a workspace-registered or platform connector,
 *                    read with `connectors.getWorkspaceConnection(id)` / `getConnection(type)`.
 *  - external_vault  A token sealed with AES-256-GCM in this app's credential vault
 *                    (see vault.server.js). The key lives in platform secrets, never in
 *                    the database. With no key configured every vault operation refuses:
 *                    there is no plaintext fallback.
 *
 * A credential reference is a locator, never a secret: `b44u:<connectorId>`,
 * `b44s:<connectorId>`, `b44p:<integrationType>`, `vault:<keyId>`. No access token or
 * refresh token is ever written to an entity, logged, or returned to the browser.
 */

export const CREDENTIAL_STRATEGIES = [
  {
    id: "simulation",
    label: "Simulation",
    description: "Deterministic test double. Holds no credential and calls no provider.",
  },
  {
    id: "base44_app_user",
    label: "Base44 app-user connector",
    description: "Each app user authorizes their own account; the token is read per request.",
  },
  {
    id: "base44_shared",
    label: "Base44 shared connector",
    description: "One shared authorization for the whole workspace or app.",
  },
  {
    id: "external_vault",
    label: "External credential vault",
    description: "Token held by an external encrypted store and fetched per execution.",
  },
];

const STRATEGY_BY_ID = Object.fromEntries(CREDENTIAL_STRATEGIES.map((s) => [s.id, s]));
export const strategyMeta = (id) => STRATEGY_BY_ID[id] ?? { id, label: id || "Unknown", description: "" };

const REF_PREFIX = {
  b44u: "base44_app_user",
  b44s: "base44_shared",
  b44p: "base44_shared",
  vault: "external_vault",
};

/**
 * Which strategy a connection uses, from its mode and credential reference.
 * Pure: safe to call anywhere on the server, including for a browser projection.
 */
export function strategyOf(connection) {
  if (!connection) return "simulation";
  if ((connection.mode ?? "simulation") === "simulation") return "simulation";
  const ref = String(connection.credential_ref ?? "");
  const prefix = ref.split(":")[0];
  return REF_PREFIX[prefix] ?? "external_vault";
}

/**
 * Whether this connection can currently produce a credential, without fetching one.
 * Used for display and for refusing a job before it is queued.
 */
export function credentialReadiness(connection, now = new Date()) {
  const strategy = strategyOf(connection);
  const meta = strategyMeta(strategy);

  // Authorization validity is enforced for every strategy, simulation included: an
  // expired authorization must never resolve, whichever adapter would consume it.
  if (!providerById(connection?.provider)) {
    return { strategy, label: meta.label, ready: false, code: "unknown_provider", reason: "Unknown provider." };
  }
  if (connection.status !== "connected") {
    return {
      strategy,
      label: meta.label,
      ready: false,
      code: "not_connected",
      reason: "The account is not connected.",
    };
  }
  if (connection.token_expires_at && new Date(connection.token_expires_at).getTime() <= now.getTime()) {
    return {
      strategy,
      label: meta.label,
      ready: false,
      code: "expired",
      reason: "The authorization expired and must be renewed.",
    };
  }
  if (strategy === "simulation") {
    // A simulation account holds no credential by design; its validity was checked above.
    return { strategy, label: meta.label, ready: true, code: "simulation", reason: "" };
  }
  if (!connection.credential_ref) {
    return {
      strategy,
      label: meta.label,
      ready: false,
      code: "missing_credential",
      reason: "No credential is linked to this account.",
    };
  }
  if (strategy === "external_vault") {
    const vault = vaultStatus();
    if (!vault.configured) {
      return {
        strategy,
        label: meta.label,
        ready: false,
        code: "vault_not_configured",
        reason: vault.reason || "No credential vault key is configured for this app.",
      };
    }
    return { strategy, label: meta.label, ready: true, code: "vault", reason: "" };
  }
  return { strategy, label: meta.label, ready: true, code: "ok", reason: "" };
}

const refuse = (strategy, code, message) => ({ ok: false, strategy, code, message });

function parseRef(connection) {
  const ref = String(connection?.credential_ref ?? "");
  const index = ref.indexOf(":");
  if (index <= 0) return { prefix: "", key: "" };
  return { prefix: ref.slice(0, index), key: ref.slice(index + 1) };
}

/**
 * Resolves a usable credential for one connection.
 *
 * Returns `{ ok: true, token, strategy, key, simulated, expiresAt, scopes }` on the
 * server only, or `{ ok: false, code, strategy, message }`. Every refusal is typed so
 * the caller can map it to a job outcome instead of guessing.
 */
export async function resolveCredential({ db, connection, workspaceId, user, requireScopes = [], now = new Date() }) {
  if (!connection) return refuse("simulation", "not_found", "The account no longer exists.");
  if (connection.workspace_id !== workspaceId) {
    return refuse(strategyOf(connection), "wrong_workspace", "The account belongs to another workspace.");
  }

  const strategy = strategyOf(connection);
  const provider = providerById(connection.provider);
  if (!provider) return refuse(strategy, "unknown_provider", "The provider is not registered.");

  const readiness = credentialReadiness(connection, now);
  if (!readiness.ready) return refuse(strategy, readiness.code, readiness.reason);

  if (strategy === "simulation") {
    // Nothing secret exists for a simulation account, so nothing is fabricated here.
    return {
      ok: true,
      strategy,
      key: connection.id,
      simulated: true,
      token: "",
      expiresAt: connection.token_expires_at ?? "",
      scopes: Array.isArray(connection.granted_scopes) ? connection.granted_scopes : [],
    };
  }

  // Least privilege: a live strategy must hold at least the scopes the provider needs.
  const granted = Array.isArray(connection.granted_scopes) ? connection.granted_scopes : [];
  const needed = requireScopes.length ? requireScopes : provider.requiredScopes ?? [];
  const missing = needed.filter((scope) => !granted.includes(scope));
  if (missing.length) {
    return refuse(
      strategy,
      "insufficient_scopes",
      `The authorization is missing required permissions: ${clip(missing.join(", "), 160)}.`,
    );
  }

  if (strategy === "external_vault") {
    // The vault decrypts with the operator's key. A revoked, expired, foreign or
    // undecryptable entry refuses here instead of falling back to anything weaker.
    const stored = await loadCredential(db, {
      workspaceId,
      connectionId: connection.id,
      provider: connection.provider,
      // Lets the vault prove which account a legacy entry belongs to before it is
      // migrated to the current binding.
      expectedAccountId: connection.external_account_id ?? "",
    });
    if (!stored.ok) return refuse(strategy, stored.code, stored.message);
    if (!stored.token) return refuse(strategy, "missing_credential", "The vault holds no access token for this account.");
    return {
      ok: true,
      strategy,
      key: connection.credential_ref,
      simulated: false,
      token: stored.token,
      refreshToken: stored.refreshToken,
      expiresAt: stored.expiresAt,
      scopes: granted,
      keyVersion: stored.keyVersion,
    };
  }

  const { prefix, key } = parseRef(connection);
  if (!key) return refuse(strategy, "missing_credential", "The credential reference is malformed.");

  const connectors = db?.connectors;
  if (!connectors) return refuse(strategy, "connector_unavailable", "The connector runtime is not available.");

  let resolved;
  try {
    if (strategy === "base44_app_user") {
      // The token belongs to one app user, so it can only be resolved inside a
      // request made by that user. Unattended execution has no such session.
      if (!user?.id) {
        return refuse(
          strategy,
          "no_user_session",
          "This account is authorized per app user, so it can only be used while that user is signed in.",
        );
      }
      resolved = await connectors.getCurrentAppUserConnection(key);
    } else if (prefix === "b44p") {
      resolved = await connectors.getConnection(key);
    } else {
      resolved = await connectors.getWorkspaceConnection(key);
    }
  } catch (error) {
    const status = error?.status ?? error?.response?.status;
    if (status === 404) return refuse(strategy, "connector_not_connected", "The connector is not connected.");
    if (status === 401 || status === 403) {
      return refuse(strategy, "connector_unauthorized", "The connector authorization is not valid.");
    }
    return refuse(strategy, "connector_error", "The connector could not be reached.");
  }

  const token = resolved?.accessToken;
  if (!token) return refuse(strategy, "missing_credential", "The connector returned no access token.");

  return {
    ok: true,
    strategy,
    key,
    simulated: false,
    token,
    expiresAt: connection.token_expires_at ?? "",
    scopes: granted,
  };
}

/**
 * The only shape of a resolved credential that may leave the resolver for logging,
 * audit or a browser projection. The token is dropped here and never returned.
 */
export function redactCredential(resolved) {
  if (!resolved?.ok) {
    return { strategy: resolved?.strategy ?? "unknown", ready: false, code: resolved?.code ?? "unknown" };
  }
  return {
    strategy: resolved.strategy,
    ready: true,
    simulated: resolved.simulated,
    key: resolved.key,
    expiresAt: resolved.expiresAt,
    scopes: resolved.scopes,
  };
}

/** Maps a resolution refusal onto a job outcome. Never guesses "retryable". */
export function outcomeForCredentialFailure(code) {
  if (
    [
      "not_connected",
      "expired",
      "connector_not_connected",
      "connector_unauthorized",
      "insufficient_scopes",
      "vault_expired",
      "vault_revoked",
      "vault_entry_missing",
      "vault_decrypt_failed",
      "vault_binding_mismatch",
      "vault_key_missing",
      "vault_legacy_ambiguous",
    ].includes(code)
  ) {
    return { status: "connection_expired", errorClass: "auth" };
  }
  if (code === "no_user_session" || code === "vault_not_configured" || code === "connector_unavailable") {
    return { status: "failed", errorClass: "unknown" };
  }
  return { status: "failed", errorClass: "auth" };
}
/**
 * Deterministic simulation adapter.
 *
 * This is a test double, not a provider client. It performs no network request,
 * holds no credential and is labelled as simulated everywhere it surfaces. Its
 * outcomes depend only on the scenario and the attempt number, so the same input
 * always produces the same result and the publishing lifecycle can be verified
 * repeatably.
 */

/** FNV-1a, 32-bit, hex. Stable across processes: used for deterministic ids. */
export function fingerprint(value) {
  let hash = 0x811c9dc5;
  const input = String(value ?? "");
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

export const SIMULATION_TOKEN_DAYS = 30;

export function simulationAccountId(workspaceId, platform) {
  return `sim_${platform}_${fingerprint(`${workspaceId}:${platform}`)}`;
}

/** Fields for a new simulation connection. */
export function simulateConnection({ workspaceId, platform, displayName, scenario, now = new Date() }) {
  const expired = scenario === "expired";
  return {
    workspace_id: workspaceId,
    provider: "simulation",
    simulated_platform: platform,
    mode: "simulation",
    external_account_id: simulationAccountId(workspaceId, platform),
    display_name: displayName,
    account_type: "simulation",
    avatar_url: "",
    status: expired ? "expired" : "connected",
    granted_scopes: ["simulation.publish"],
    capabilities: [
      "validation",
      "capability_discovery",
      "content_validation",
      "media_validation",
      "publishing",
      "publishing_status",
      "disconnection",
    ],
    // A simulation account has no credential at all: the reference is a marker,
    // never a token, and nothing secret is ever written for it.
    credential_ref: "",
    token_expires_at: new Date(now.getTime() + (expired ? -86_400_000 : SIMULATION_TOKEN_DAYS * 86_400_000)).toISOString(),
    last_validated_at: now.toISOString(),
    last_synced_at: "",
    last_error: expired ? "Simulated authorization expired." : "",
    simulation_scenario: scenario,
  };
}

/** Deterministic validation: an expired authorization stays expired until reconnected. */
export function simulateValidation(connection, now = new Date()) {
  const expired =
    connection.status === "expired" ||
    (connection.token_expires_at ? new Date(connection.token_expires_at).getTime() <= now.getTime() : false);
  if (expired) {
    return {
      status: "expired",
      token_expires_at: connection.token_expires_at ?? "",
      last_error: "Simulated authorization expired. Reconnect the account to continue.",
      last_validated_at: now.toISOString(),
    };
  }
  return {
    status: "connected",
    token_expires_at: new Date(now.getTime() + SIMULATION_TOKEN_DAYS * 86_400_000).toISOString(),
    last_error: "",
    last_validated_at: now.toISOString(),
  };
}

/**
 * One simulated delivery attempt.
 *
 * Returns { outcome: "succeeded" | "failed" | "uncertain", errorClass, message,
 * retryable, externalId, response }. `retryable` is only ever true for a failure
 * the platform may safely repeat.
 */
export function simulatePublish({ scenario, attemptNumber, connection, job, now = new Date() }) {
  const attempt = Math.max(1, Number(attemptNumber) || 1);
  const platform = connection?.simulated_platform || "simulation";
  const response = (extra) => ({
    simulated: true,
    provider: "simulation",
    platform,
    scenario: scenario || "success",
    attempt,
    at: now.toISOString(),
    ...extra,
  });

  if (!connection || connection.status === "disconnected") {
    return {
      outcome: "failed",
      errorClass: "auth",
      retryable: false,
      message: "The account was disconnected before this post could be published.",
      externalId: "",
      response: response({ error: "disconnected" }),
    };
  }

  if (connection.status === "expired") {
    return {
      outcome: "failed",
      errorClass: "auth",
      retryable: false,
      message: "The authorization for this account has expired. Reconnect it before publishing.",
      externalId: "",
      response: response({ error: "expired_authorization" }),
    };
  }

  if (scenario === "permanent_error") {
    return {
      outcome: "failed",
      errorClass: "validation",
      retryable: false,
      message: "The simulated provider rejected this post permanently (scenario: permanent failure).",
      externalId: "",
      response: response({ error: "permanent_rejection" }),
    };
  }

  if (scenario === "retryable_error" && attempt < 2) {
    return {
      outcome: "failed",
      errorClass: "rate_limit",
      retryable: true,
      message: "The simulated provider returned a temporary rate limit (scenario: temporary failure).",
      externalId: "",
      response: response({ error: "rate_limited" }),
    };
  }

  if (scenario === "uncertain_delivery") {
    return {
      outcome: "uncertain",
      errorClass: "uncertain",
      retryable: false,
      message:
        "The simulated provider did not confirm delivery. Treat this post as possibly published until the outcome is reconciled.",
      externalId: "",
      response: response({ error: "no_confirmation" }),
    };
  }

  // Deterministic and idempotent: the same job always maps to the same external id.
  const externalId = `sim_${platform}_${fingerprint(job?.idempotency_key || job?.id || "job")}`;
  return {
    outcome: "succeeded",
    errorClass: "none",
    retryable: false,
    message: "Simulated publication recorded.",
    externalId,
    response: response({ external_id: externalId }),
  };
}
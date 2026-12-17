import { secrets } from "@/lib/local/secrets.server";
import { simulatePublish } from "./simulation.server";
import { publishToFacebook } from "./providers/facebook.server";
import { publishToInstagram } from "./providers/instagram.server";

/**
 * Provider dispatch for one delivery attempt.
 *
 * The single place that decides whether anything may leave the building. Two
 * independent conditions must hold before a real provider is contacted:
 *   1. the connection is a live connection (never a simulation account), and
 *   2. the server-side feature flag REAL_PUBLISHING_ENABLED is "true".
 *
 * The flag is read from a platform secret on every call. No request field, job field
 * or header is consulted, so a browser cannot enable real publishing — the only way is
 * for an operator to set the secret.
 */

export function realPublishingEnabled() {
  return String(secrets.get("REAL_PUBLISHING_ENABLED") ?? "").trim().toLowerCase() === "true";
}

/** What the UI and the admin page may know about the flag. Never the value itself. */
export function publishingFeatureFlag() {
  const raw = secrets.get("REAL_PUBLISHING_ENABLED");
  return {
    enabled: realPublishingEnabled(),
    configured: raw !== undefined && raw !== null && String(raw).trim() !== "",
    default_when_unset: false,
  };
}

const disabled = (provider) => ({
  outcome: "failed",
  errorClass: "provider_permanent",
  retryable: false,
  message:
    "REAL_PUBLISHING_DISABLED: external publishing is switched off on this deployment. Nothing was sent to the provider.",
  externalId: "",
  response: { provider, disabled: true },
});

/**
 * One delivery attempt. Returns the same contract the simulation adapter returns:
 * { outcome, errorClass, retryable, message, externalId, response }.
 *
 * `fetchImpl` is injectable so mocked provider tests can drive the adapters without a
 * network; production passes nothing and the adapters refuse to call out.
 */
export async function deliver({ connection, job, content, credential, mediaUrls = [], fetchImpl }) {
  const provider = String(connection?.provider ?? "");

  // A simulation account is always simulated, whatever else is configured.
  if (provider === "simulation" || connection?.mode === "simulation") {
    return simulatePublish({
      scenario: job?.simulation_scenario,
      attemptNumber: job?.attempt_count,
      connection,
      job,
    });
  }

  if (!realPublishingEnabled()) return disabled(provider);

  const token = credential?.token ?? "";
  if (provider === "facebook") {
    return publishToFacebook({ connection, job, content, token, fetchImpl });
  }
  if (provider === "instagram") {
    return publishToInstagram({ connection, job, content, token, mediaUrls, fetchImpl });
  }

  return {
    outcome: "failed",
    errorClass: "provider_permanent",
    retryable: false,
    message: `No publishing adapter exists for ${provider} yet.`,
    externalId: "",
    response: { provider, error: "adapter_missing" },
  };
}
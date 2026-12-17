import { all, assertCanWrite, audit, clip, logActivity, membershipFor } from "@/lib/workspace.server";
import { BLOCKED_PROVIDERS, SIMULATED_PLATFORMS, providerById } from "./providers";
import { credentialReadiness, strategyMeta } from "./credentials.server";
import { hasLiveLease } from "./lifecycle";
import { simulateConnection, simulateValidation } from "./simulation.server";
import { verifyConnectionCredential } from "./verification.server";

/**
 * Server-only connection logic. Every entry point re-checks workspace membership
 * itself, so a caller cannot reach another tenant's connection by passing a
 * foreign id, and no token, secret or credential reference ever leaves the server.
 */

/** Browser-safe projection: `credential_ref` is reduced to a boolean. */
export function publicConnection(row) {
  const provider = providerById(row.provider);
  const readiness = credentialReadiness(row);
  return {
    id: row.id,
    workspace_id: row.workspace_id,
    provider: row.provider,
    provider_label: provider?.label ?? row.provider,
    simulated_platform: row.simulated_platform ?? "",
    mode: row.mode ?? "simulation",
    external_account_id: row.external_account_id ?? "",
    display_name: row.display_name ?? "",
    account_type: row.account_type ?? "",
    avatar_url: row.avatar_url ?? "",
    status: row.status ?? "disconnected",
    granted_scopes: Array.isArray(row.granted_scopes) ? row.granted_scopes : [],
    capabilities: Array.isArray(row.capabilities) ? row.capabilities : [],
    has_credential: !!row.credential_ref,
    credential_strategy: readiness.strategy,
    credential_strategy_label: strategyMeta(readiness.strategy).label,
    credential_ready: readiness.ready,
    credential_blocked_reason: readiness.reason,
    token_expires_at: row.token_expires_at ?? "",
    last_validated_at: row.last_validated_at ?? "",
    last_synced_at: row.last_synced_at ?? "",
    last_error: row.last_error ?? "",
    simulation_scenario: row.simulation_scenario ?? "",
    created_date: row.created_date,
    updated_date: row.updated_date,
  };
}

export async function listConnections(db, userId, workspaceId) {
  await membershipFor(db, userId, workspaceId);
  const rows = await all(db.entities.SocialConnection, { workspace_id: workspaceId }, { sort: "-created_date", limit: 50 });
  return rows.map(publicConnection);
}

async function loadConnection(db, userId, workspaceId, id) {
  const membership = await membershipFor(db, userId, workspaceId);
  assertCanWrite(membership);
  const row = await db.entities.SocialConnection.get(id);
  if (row.workspace_id !== workspaceId) throw new Error("Account not found in this workspace.");
  return row;
}

export async function connectSimulation(db, user, workspaceId, input) {
  const membership = await membershipFor(db, user.id, workspaceId);
  assertCanWrite(membership);

  const platform = providerById(input.simulated_platform);
  // Real providers carry mode "oauth"; a simulation account may stand in for any of them.
  if (!platform || !SIMULATED_PLATFORMS.some((p) => p.id === platform.id)) {
    throw new Error("Choose the social platform this simulation account should stand in for.");
  }

  const existing = await all(
    db.entities.SocialConnection,
    { workspace_id: workspaceId, provider: "simulation", simulated_platform: platform.id },
    { limit: 10 },
  );
  if (existing.some((row) => row.status !== "disconnected")) {
    throw new Error(`This workspace already has a simulation account for ${platform.label}. Disconnect it first.`);
  }

  const fields = simulateConnection({
    workspaceId,
    platform: platform.id,
    displayName: clip(input.display_name, 80) || `${platform.label} (simulation)`,
    scenario: input.scenario === "expired" ? "expired" : "connected",
  });

  const created = await db.entities.SocialConnection.create({ ...fields, connected_by_id: user.id, created_by_id: user.id });
  await audit(db, user, workspaceId, "social.connected", "SocialConnection", created.id, `Simulation · ${platform.label}`);
  await logActivity(db, user, workspaceId, {
    type: "social",
    description: `Simulation account connected for ${platform.label} (no real authorization)`,
    entityType: "SocialConnection",
    entityId: created.id,
  });
  return publicConnection(created);
}

/**
 * "Validate" asks what the stored authorization actually is. A simulation account is
 * checked locally; a real one is introspected at the provider, and the verdict decides the
 * stored status. An unreachable provider changes nothing, because a failed inspection is
 * not evidence about the credential.
 */
export async function validateConnection(db, user, workspaceId, id) {
  const row = await loadConnection(db, user, workspaceId, id);

  if (row.provider === "simulation") {
    const next = simulateValidation(row);
    const updated = await db.entities.SocialConnection.update(row.id, next);
    await audit(db, user, workspaceId, "social.validated", "SocialConnection", row.id, next.status);
    return {
      connection: publicConnection(updated),
      verification: {
        ok: next.status === "connected",
        code: next.status === "connected" ? "simulation" : "expired",
        state: next.status === "connected" ? "valid" : "reauth_required",
        message:
          next.status === "connected"
            ? "Simulation account validated. No provider was contacted."
            : "Simulated authorization expired. Reconnect the account to continue.",
        checked_at: next.last_validated_at,
        source: "simulation",
        expires_at: next.token_expires_at,
        data_access_expires_at: "",
        granted_scopes: [],
        missing_scopes: [],
      },
    };
  }

  const { patch, verification } = await verifyConnectionCredential({ db, connection: row, workspaceId, user });
  const updated = patch ? await db.entities.SocialConnection.update(row.id, patch) : row;

  await audit(
    db,
    user,
    workspaceId,
    verification.ok ? "social.validated" : "social.verification_refused",
    "SocialConnection",
    row.id,
    `${verification.code}${patch?.status ? ` → ${patch.status}` : ""}`,
  );
  if (patch?.status && patch.status !== row.status) {
    await logActivity(db, user, workspaceId, {
      type: "social",
      description: `Authorization check changed ${clip(row.display_name, 60)} to ${patch.status.replace(/_/g, " ")}`,
      entityType: "SocialConnection",
      entityId: row.id,
      status: verification.ok ? "success" : "warning",
    });
  }

  return { connection: publicConnection(updated), verification };
}

export async function reconnectConnection(db, user, workspaceId, id) {
  const row = await loadConnection(db, user, workspaceId, id);
  if (row.provider !== "simulation") {
    throw new Error("Reconnecting a real provider is not implemented. Its authorization flow is blocked.");
  }
  const now = new Date();
  const updated = await db.entities.SocialConnection.update(row.id, {
    status: "connected",
    simulation_scenario: "connected",
    token_expires_at: new Date(now.getTime() + 30 * 86_400_000).toISOString(),
    last_validated_at: now.toISOString(),
    last_error: "",
  });
  await audit(db, user, workspaceId, "social.reconnected", "SocialConnection", row.id, updated.display_name);
  await logActivity(db, user, workspaceId, {
    type: "social",
    description: `Simulation account reconnected: ${clip(updated.display_name, 80)}`,
    entityType: "SocialConnection",
    entityId: row.id,
  });
  return publicConnection(updated);
}

/**
 * Disconnect: the connection is marked disconnected, its credential reference is
 * cleared and every job that has not started is cancelled. A job whose worker still
 * holds a live lease is left to finish and report its own outcome; a job whose lease
 * already expired has no worker left and is cancelled as well.
 */
export async function disconnectConnection(db, user, workspaceId, id) {
  const row = await loadConnection(db, user, workspaceId, id);

  const updated = await db.entities.SocialConnection.update(row.id, {
    status: "disconnected",
    credential_ref: "",
    token_expires_at: "",
    last_validated_at: new Date().toISOString(),
    last_error: "",
  });

  const cancelled = await db.entities.PublishingJob.updateMany(
    { workspace_id: workspaceId, connection_id: row.id, status: { $in: ["queued", "retry_required", "connection_expired"] } },
    { $set: { status: "cancelled", error_message: "Cancelled because the account was disconnected." } },
  );

  // A job whose worker died mid-run has no live lease, so nothing is publishing it.
  const inFlight = await all(
    db.entities.PublishingJob,
    { workspace_id: workspaceId, connection_id: row.id, status: "publishing" },
    { limit: 25 },
  );
  let stalledCancelled = 0;
  for (const job of inFlight) {
    if (hasLiveLease(job)) continue;
    const res = await db.entities.PublishingJob.updateMany(
      { id: job.id, workspace_id: workspaceId, status: "publishing", claim_token: job.claim_token ?? "" },
      {
        $set: {
          status: "cancelled",
          claim_token: "",
          lease_expires_at: "",
          execution_owner: "",
          error_message: "Cancelled because the account was disconnected.",
        },
      },
    );
    stalledCancelled += res?.updated ?? 0;
  }

  await audit(
    db,
    user,
    workspaceId,
    "social.disconnected",
    "SocialConnection",
    row.id,
    `${clip(row.display_name, 60)} · ${(cancelled?.updated ?? 0) + stalledCancelled} job(s) cancelled`,
  );
  await logActivity(db, user, workspaceId, {
    type: "social",
    description: `Account disconnected: ${clip(row.display_name, 80)}`,
    entityType: "SocialConnection",
    entityId: row.id,
  });
  return {
    connection: publicConnection(updated),
    cancelled_jobs: (cancelled?.updated ?? 0) + stalledCancelled,
  };
}

/**
 * What a real authorization would need. Nothing is redirected and no credential is
 * requested: the platform cannot store a per-connection token securely yet, so the
 * adapter reports itself blocked instead of starting a flow it cannot finish.
 */
export function authorizationRequirements(providerId) {
  const provider = providerById(providerId);
  if (!provider) throw new Error("Unknown provider.");
  if (provider.mode === "simulation") {
    return { ok: true, provider: provider.id, blocked: false, requirements: [] };
  }
  if (!BLOCKED_PROVIDERS.some((p) => p.id === provider.id)) throw new Error("Unknown provider.");
  return {
    ok: false,
    blocked: true,
    provider: provider.id,
    label: provider.label,
    reason: provider.blockedReason,
    requirements: [
      "An OAuth application registered with the provider, with its client id and secret stored as app secrets",
      "Encrypted per-connection storage for access and refresh tokens (the platform has no per-connection vault)",
      "A public HTTPS callback route that validates OAuth state and PKCE before exchanging a code",
      "Provider review and approval for the requested publishing scopes",
    ],
    scopes: provider.requiredScopes,
    implemented: provider.implemented,
  };
}

export async function requestAuthorization(db, user, workspaceId, providerId) {
  await membershipFor(db, user.id, workspaceId);
  const plan = authorizationRequirements(providerId);
  await audit(db, user, workspaceId, "social.authorization_blocked", "SocialProvider", providerId, plan.blocked ? "blocked" : "ok");
  return plan;
}
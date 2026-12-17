import { all } from "@/lib/workspace.server";
import { PROVIDERS, REAL_PROVIDERS } from "@/lib/social/providers";
import { providerMatrix, providerReadiness } from "@/lib/social/provider-auth.server";
import { publishingFeatureFlag, realPublishingEnabled } from "@/lib/social/adapters.server";
import { refreshCapability } from "@/lib/social/refresh.server";
import { getSchedulerStatus } from "@/lib/social/scheduler.server";
import { vaultStatus } from "@/lib/social/vault.server";

/**
 * Operator diagnostics.
 *
 * Admin-only, and deliberately incapable of leaking a secret: it reports whether each
 * input is present, never its value. No token, client secret, refresh token or key
 * material is read into the response — the vault reports its key version, not its key.
 */

const SCHEDULE_MINUTES = [5, 10, 15, 30];
const CREDITS_PER_STEP = 0.1;

export function consumptionEstimate({ stepsPerRun = 1 } = {}) {
  return SCHEDULE_MINUTES.map((minutes) => {
    const runsPerDay = (24 * 60) / minutes;
    const runsPerMonth = Math.round(runsPerDay * 30);
    return {
      every_minutes: minutes,
      runs_per_day: Math.round(runsPerDay),
      runs_per_month: runsPerMonth,
      workflow_steps_per_month: runsPerMonth * stepsPerRun,
      estimated_integration_credits: Math.round(runsPerMonth * stepsPerRun * CREDITS_PER_STEP * 10) / 10,
      note: "Workflow steps are charged at about 1 integration credit per 10 steps.",
    };
  });
}

export async function integrationStatus(db, user, now = new Date()) {
  if (!user || user.role !== "admin") {
    throw new Error("Only an app administrator can open integration diagnostics.");
  }

  const matrix = providerMatrix();
  const vault = vaultStatus();
  const scheduler = await getSchedulerStatus(db, now);

  const [connections, runs] = await Promise.all([
    all(db.entities.SocialConnection, {}, { limit: 200 }),
    all(db.entities.SchedulerRun, {}, { sort: "-created_date", limit: 50 }),
  ]);

  const soon = new Date(now.getTime() + 48 * 3600_000).toISOString();
  const live = connections.filter((c) => c.mode === "live");
  const failing = runs.filter((r) => r.status === "failed");

  const providers = REAL_PROVIDERS.map((provider) => {
    const readiness = providerReadiness(provider);
    const refresh = refreshCapability(provider);
    return {
      ...readiness,
      refresh_supported: refresh.supported,
      refresh_note: refresh.note,
      connected_accounts: live.filter((c) => c.provider === provider.id).length,
    };
  });

  const callback = providerReadiness(REAL_PROVIDERS[0]);

  return {
    checked_at: now.toISOString(),
    providers,
    catalogue_size: PROVIDERS.length,
    oauth_callback_configured: !callback.missing.includes("OAUTH_REDIRECT_URI"),
    oauth_callback_path: "/api/public-routes/oauth-callback",
    vault: {
      configured: vault.configured,
      code: vault.code,
      key_version: vault.keyVersion,
      note: vault.reason,
    },
    scheduler: {
      ...scheduler,
      failed_runs: failing.length,
      runs_checked: runs.length,
      last_failure: failing[0]?.started_at ?? null,
    },
    publishing_flag: publishingFeatureFlag(),
    real_publishing_enabled: realPublishingEnabled(),
    accounts: {
      total: connections.length,
      live: live.length,
      expiring_within_48h: live.filter((c) => c.token_expires_at && c.token_expires_at <= soon).length,
      needing_reconnection: live.filter((c) => ["expired", "needs_attention", "error"].includes(c.status)).length,
    },
    consumption: consumptionEstimate(),
    readiness_checklist: [
      { item: "Application published (stable public URL)", done: false, note: "Required before Meta can validate a redirect URI." },
      { item: "Custom domain connected", done: false, note: "Optional for testing; required for launch." },
      { item: "OAuth callback URL configured", done: !callback.missing.includes("OAUTH_REDIRECT_URI") },
      { item: "OAuth state signing secret configured", done: !callback.missing.includes("OAUTH_STATE_SECRET") },
      { item: "Credential vault key configured", done: vault.configured },
      { item: "Meta app created and scopes granted", done: false },
      { item: "Meta app review and business verification", done: false },
      { item: "Real publishing flag (stays off until launch)", done: !realPublishingEnabled() },
      { item: "Privacy policy and data deletion pages reachable", done: false },
    ],
  };
}
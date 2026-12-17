import { all, membershipFor } from "@/lib/workspace.server";
import { JOB_STATUSES, RUNNABLE_STATUSES } from "./lifecycle";
import { getSchedulerStatus } from "./scheduler.server";
import { deliverySummary } from "./delivery-metrics.server";

/**
 * Publishing operations summary for one workspace: the counters behind the operations
 * view, the accounts that need attention, and what the scheduler last did. Every number
 * is computed on the server from this workspace's records only.
 */

const EXPIRING_WINDOW_MS = 48 * 3600_000;

export async function getOperations(db, userId, workspaceId, now = new Date()) {
  await membershipFor(db, userId, workspaceId);

  const counts = {};
  for (const status of JOB_STATUSES) {
    counts[status.id] = await db.entities.PublishingJob.count({ workspace_id: workspaceId, status: status.id });
  }

  const [dueNow, retryDue, connections, scheduler, delivery] = await Promise.all([
    db.entities.PublishingJob.count({
      workspace_id: workspaceId,
      status: { $in: RUNNABLE_STATUSES },
      scheduled_for: { $lte: now.toISOString() },
    }),
    db.entities.PublishingJob.count({ workspace_id: workspaceId, status: "retry_required" }),
    all(db.entities.SocialConnection, { workspace_id: workspaceId }, { limit: 100 }),
    getSchedulerStatus(db, now),
    // A simulation must never be reported as an external publication.
    deliverySummary(db, workspaceId),
  ]);

  const soon = now.getTime() + EXPIRING_WINDOW_MS;
  const attention = connections
    .filter((c) => c.status !== "connected")
    .map((c) => ({
      id: c.id,
      display_name: c.display_name ?? "",
      provider: c.provider,
      status: c.status,
      last_error: c.last_error ?? "",
    }));

  const expiring = connections
    .filter(
      (c) =>
        c.status === "connected" &&
        c.token_expires_at &&
        new Date(c.token_expires_at).getTime() <= soon,
    )
    .map((c) => ({ id: c.id, display_name: c.display_name ?? "", provider: c.provider, token_expires_at: c.token_expires_at }));

  return {
    summary: {
      scheduled: counts.queued ?? 0,
      due_now: dueNow,
      publishing: counts.publishing ?? 0,
      published: counts.published ?? 0,
      failed: counts.failed ?? 0,
      retry_scheduled: retryDue,
      awaiting_reconciliation: counts.uncertain_delivery ?? 0,
      cancelled: counts.cancelled ?? 0,
      disconnected_accounts: attention.length,
      expiring_credentials: expiring.length,
      total: Object.values(counts).reduce((sum, value) => sum + value, 0),
    },
    counts,
    delivery,
    connections: { attention, expiring },
    scheduler,
  };
}
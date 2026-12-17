import { all, clip, newRef } from "@/lib/workspace.server";
import { RUNNABLE_STATUSES } from "./lifecycle";
import { runJob, settleStalledRun } from "./publishing-runner.server";
import { safeNotify } from "@/lib/notifications.server";

/**
 * Automatic scheduler.
 *
 * One tick = settle interrupted runs, then execute the jobs that are due, across every
 * workspace, within a wall-clock budget. It is invoked by a native scheduled workflow
 * (a five-minute cron cadence) through an admin-only server route — never from the
 * browser, and never from an unauthenticated endpoint.
 *
 * Guarantees:
 *  - No second execution engine: it calls the same runJob the manual action calls.
 *  - Concurrency safe: two ticks can overlap, but a job is claimed with a conditional
 *    write before it is delivered, so the loser cannot publish the same post.
 *  - Bounded: a scan limit, a batch size and a time budget; work left over is reported
 *    as remaining so the next tick continues instead of starting over.
 *  - Fair: jobs are taken round-robin across workspaces, so one large workspace cannot
 *    starve another within the batch.
 *  - Timezone safe: every comparison is on UTC instants. A workspace's timezone only
 *    affects how a schedule is displayed, never whether a job is due.
 */

export const SCHEDULER_INTERVAL_MINUTES = 5;
export const DEFAULT_BUDGET_MS = 20_000;
export const DEFAULT_BATCH_SIZE = 5;
export const STALE_AFTER_MS = 15 * 60_000;

const leaseExpired = (job, now) => !job?.lease_expires_at || new Date(job.lease_expires_at).getTime() <= now.getTime();

/** A job is due when its UTC instant is at or before now. Nothing local is compared. */
export const isDue = (scheduledFor, now = new Date()) =>
  !!scheduledFor && new Date(scheduledFor).getTime() <= now.getTime();

/** The next instant the schedule fires. Five-minute steps align in every timezone. */
export function nextRunBoundary(now = new Date(), intervalMinutes = SCHEDULER_INTERVAL_MINUTES) {
  const step = intervalMinutes * 60_000;
  return new Date(Math.ceil((now.getTime() + 1) / step) * step).toISOString();
}

/** Round-robin across workspaces, so the batch cannot be monopolised by one tenant. */
export function fairQueue(jobs, batchSize) {
  const groups = new Map();
  for (const job of jobs) {
    const list = groups.get(job.workspace_id) ?? [];
    list.push(job);
    groups.set(job.workspace_id, list);
  }
  const ordered = [...groups.entries()].sort(
    ([, a], [, b]) => new Date(a[0]?.scheduled_for ?? 0).getTime() - new Date(b[0]?.scheduled_for ?? 0).getTime(),
  );

  const picked = [];
  let index = 0;
  while (picked.length < batchSize) {
    let added = false;
    for (const [, list] of ordered) {
      const job = list[index];
      if (!job) continue;
      picked.push(job);
      added = true;
      if (picked.length >= batchSize) break;
    }
    if (!added) break;
    index += 1;
  }
  return picked;
}

export async function discoverDueJobs(db, now = new Date(), scanLimit = 200) {
  return all(
    db.entities.PublishingJob,
    { status: { $in: RUNNABLE_STATUSES }, scheduled_for: { $lte: now.toISOString() } },
    { sort: "scheduled_for", limit: scanLimit },
  );
}

/** Expiring and broken credentials produce one notification per connection and day. */
export async function scanCredentialHealth(db, now = new Date()) {
  const soon = new Date(now.getTime() + 48 * 3600_000).toISOString();
  const day = now.toISOString().slice(0, 10);
  const connections = await all(db.entities.SocialConnection, {}, { limit: 200 });
  const created = [];

  for (const connection of connections) {
    if (connection.mode !== "live") continue;

    if (connection.status === "connected" && connection.token_expires_at && connection.token_expires_at <= soon) {
      const row = await safeNotify(db, {
        workspaceId: connection.workspace_id,
        type: "credential_expiring",
        title: "A social account authorization expires soon",
        body: `${connection.display_name || "An account"} expires on ${connection.token_expires_at}. Reconnect it to keep scheduled posts publishing.`,
        entityType: "SocialConnection",
        entityId: connection.id,
        dedupeKey: `cred:${connection.id}:${day}`,
      });
      if (row) created.push(row.id);
    }

    if (connection.status === "expired" || connection.status === "error" || connection.status === "needs_attention") {
      const row = await safeNotify(db, {
        workspaceId: connection.workspace_id,
        type: "reconnection_required",
        title: "A social account needs reconnecting",
        body: `${connection.display_name || "An account"} is ${String(connection.status).replace(/_/g, " ")}. Scheduled posts for it cannot be delivered until it is reconnected.`,
        entityType: "SocialConnection",
        entityId: connection.id,
        dedupeKey: `conn:${connection.id}:${connection.status}`,
      });
      if (row) created.push(row.id);
    }
  }
  return { examined: connections.length, created: created.length };
}

/**
 * One scheduler tick. The actor is the workflow's creator (an app admin); it is used for
 * audit rows only and never grants access to a workspace by itself — every job is loaded
 * and written by its own workspace id.
 */
export async function runSchedulerTick(db, actor, options = {}) {
  const now = options.now ?? new Date();
  const budgetMs = options.budgetMs ?? DEFAULT_BUDGET_MS;
  const batchSize = options.batchSize ?? DEFAULT_BATCH_SIZE;
  const trigger = options.trigger ?? "scheduled";
  const startedAt = Date.now();
  const correlationId = newRef();

  const run = await db.entities.SchedulerRun.create({
    status: "running",
    trigger,
    started_at: now.toISOString(),
    budget_ms: budgetMs,
    correlation_id: correlationId,
  });

  const workspaces = new Set();
  const delivered = [];
  const skipped = [];
  let dueCount = 0;
  let attempted = 0;

  try {
    const stalled = await all(db.entities.PublishingJob, { status: "publishing" }, { sort: "lease_expires_at", limit: 25 });
    for (const job of stalled) {
      if (!leaseExpired(job, now)) continue;
      await settleStalledRun(db, actor, job.workspace_id, job, now);
      workspaces.add(job.workspace_id);
    }

    const due = await discoverDueJobs(db, now);
    const ready = due.filter((job) => !job.next_retry_at || new Date(job.next_retry_at).getTime() <= now.getTime());
    dueCount = ready.length;
    for (const job of due) workspaces.add(job.workspace_id);

    for (const job of fairQueue(ready, batchSize)) {
      if (Date.now() - startedAt > budgetMs) break;
      attempted += 1;
      try {
        const result = await runJob(db, actor, job.workspace_id, job.id, { origin: "scheduled", system: true });
        delivered.push({ job_id: job.id, workspace_id: job.workspace_id, status: result.status });
      } catch (error) {
        skipped.push({ job_id: job.id, workspace_id: job.workspace_id, reason: clip(error?.message, 200) });
      }
    }

    await scanCredentialHealth(db, now);

    const remaining = Math.max(0, dueCount - attempted);
    await db.entities.SchedulerRun.update(run.id, {
      status: remaining ? "budget_exhausted" : "succeeded",
      finished_at: new Date().toISOString(),
      elapsed_ms: Date.now() - startedAt,
      workspaces_scanned: workspaces.size,
      jobs_due: dueCount,
      jobs_attempted: attempted,
      delivered: delivered.length,
      skipped: skipped.length,
      remaining,
      detail: clip(JSON.stringify({ delivered, skipped }).slice(0, 1500), 1500),
    });

    return {
      ok: true,
      correlation_id: correlationId,
      workspaces: workspaces.size,
      due: dueCount,
      attempted,
      delivered: delivered.length,
      skipped: skipped.length,
      remaining,
      elapsed_ms: Date.now() - startedAt,
    };
  } catch (error) {
    await db.entities.SchedulerRun.update(run.id, {
      status: "failed",
      finished_at: new Date().toISOString(),
      elapsed_ms: Date.now() - startedAt,
      workspaces_scanned: workspaces.size,
      jobs_due: dueCount,
      jobs_attempted: attempted,
      delivered: delivered.length,
      skipped: skipped.length,
      error: clip(error?.message, 400),
    });

    // A scheduler that cannot run is an operational event for every workspace that had
    // work waiting — the only case where one tick writes to several workspaces.
    const hour = now.toISOString().slice(0, 13);
    for (const workspaceId of [...workspaces].slice(0, 10)) {
      await safeNotify(db, {
        workspaceId,
        type: "scheduler_unavailable",
        title: "Automatic publishing did not run",
        body: "The scheduled publishing run failed. Scheduled posts stay queued and will be retried by the next run.",
        entityType: "SchedulerRun",
        entityId: run.id,
        dedupeKey: `scheduler:${workspaceId}:${hour}`,
      });
    }

    return { ok: false, correlation_id: correlationId, error: clip(error?.message, 300) };
  }
}

/** What the workspace should be told about the scheduler: last run, next expected run. */
export async function getSchedulerStatus(db, now = new Date()) {
  const rows = await all(db.entities.SchedulerRun, {}, { sort: "-created_date", limit: 1 });
  const last = rows[0] ?? null;
  const finished = last?.finished_at ? new Date(last.finished_at).getTime() : 0;

  return {
    interval_minutes: SCHEDULER_INTERVAL_MINUTES,
    next_expected_at: nextRunBoundary(now),
    last_run: last
      ? {
          id: last.id,
          status: last.status,
          trigger: last.trigger,
          started_at: last.started_at,
          finished_at: last.finished_at,
          elapsed_ms: last.elapsed_ms ?? 0,
          workspaces: last.workspaces_scanned ?? 0,
          due: last.jobs_due ?? 0,
          delivered: last.delivered ?? 0,
          skipped: last.skipped ?? 0,
          remaining: last.remaining ?? 0,
          error: last.error ?? "",
        }
      : null,
    healthy: !!last && last.status !== "failed" && now.getTime() - finished < STALE_AFTER_MS,
  };
}
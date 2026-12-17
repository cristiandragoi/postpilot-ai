import { all, assertCanWrite, audit, clip, logActivity, membershipFor, newRef } from "@/lib/workspace.server";
import {
  RUNNABLE_STATUSES,
  canCancelJob,
  canRescheduleJob,
  canRetryJob,
  hasLiveLease,
  jobStatusMeta,
  needsReschedule,
} from "./lifecycle";
import { advanceContent, loadJob, publicJob } from "./publishing.server";
import { fingerprint } from "./simulation.server";
import { deliver } from "./adapters.server";
import { validateForConnection } from "./validation";
import { outcomeForCredentialFailure, resolveCredential } from "./credentials.server";
import { ensureFreshCredential } from "./refresh.server";
import { safeNotify } from "@/lib/notifications.server";
import { resolveDeliveryMedia } from "@/lib/media-access.server";
import {
  DEFAULT_MAX_DELAY_HOURS,
  MAX_DELAY_LIMIT_HOURS,
  connectionIdentity,
  contentSnapshot,
  freshnessCheck,
  timeFreshness,
} from "./freshness";
import { approvalState } from "./approval";

/**
 * Publishing execution: one attempt at a time, under a lease.
 *
 * Ownership is taken with a single conditional write (compare-and-set on status +
 * claim token), so two concurrent executions — manual or scheduled — cannot both
 * deliver the same post.
 *
 * Interrupted runs are classified, never guessed. Before the provider is called the
 * attempt records a dispatch marker (write-ahead intent). A run that stopped with a
 * marker may have published, so it becomes `uncertain_delivery` and needs a human
 * decision; a run that stopped before its marker provably never reached the provider
 * and is queued again. Nothing is retried blindly.
 */

const LEASE_MS = 60_000;
const RETRY_DELAY_MS = 5 * 60_000;
const DISPATCH_MARKER = "dispatched";

const leaseExpired = (job, now = Date.now()) => {
  if (!job?.lease_expires_at) return true;
  return new Date(job.lease_expires_at).getTime() <= now;
};

/**
 * Loads a job for the scheduler, which has no workspace session. Isolation is preserved
 * because the job is only accepted when it belongs to the workspace being executed, and
 * every subsequent write is conditional on that same workspace id.
 */
async function loadScopedJob(db, workspaceId, jobId) {
  const job = await db.entities.PublishingJob.get(jobId).catch(() => null);
  if (!job || job.workspace_id !== workspaceId) throw new Error("Job not found in this workspace.");
  return job;
}

async function latestAttempt(db, workspaceId, jobId) {
  const rows = await all(
    db.entities.PublishingAttempt,
    { workspace_id: workspaceId, job_id: jobId },
    { sort: "-created_date", limit: 1 },
  );
  return rows[0] ?? null;
}

/** True when the attempt reached the point of handing the post to the provider. */
const wasDispatched = (attempt) => String(attempt?.provider_response ?? "").includes(`"phase":"${DISPATCH_MARKER}"`);

/**
 * Everything that must hold before a post may be handed to a provider, evaluated at one
 * instant with an injected clock. Returns the first blocker, or `{ ok: true }`.
 *
 *  - A real job must carry its evidence: a content snapshot, an approval for that exact
 *    version, and a verified destination. A legacy real job carries none of it and is held
 *    for review instead of being dispatched on trust.
 *  - The content's approval must cover what would be posted now.
 *  - The job must still be inside its publishing window.
 */
export function dispatchGate({ job, content, connection, now = new Date() }) {
  const live = (job?.mode ?? "simulation") === "live";

  if (live) {
    const missing = [];
    if (!String(job?.content_fingerprint ?? "")) missing.push("a content snapshot");
    if (!String(job?.approval_fingerprint ?? "")) missing.push("an approval for the queued version");
    if (!String(job?.connection_account_id ?? "") || !String(job?.destination_verified_at ?? "")) {
      missing.push("a verified destination account");
    }
    if (missing.length) {
      return {
        ok: false,
        status: "review_required",
        code: "missing_evidence",
        message: `This real publishing job is missing ${missing.join(", ")}, so nothing was sent. Review the post, approve it and reschedule the job.`,
      };
    }
  }

  const approval = approvalState({ job, content });
  if (live && !approval.ok) {
    return { ok: false, status: "review_required", code: approval.code, message: approval.message };
  }

  const timing = timeFreshness(job, now);
  if (!timing.ok) {
    return { ok: false, status: "expired", code: "expired", message: timing.message };
  }

  return { ok: true, code: "ok", message: "", approval, timing };
}

/** Records a hold once: audit row, activity entry and a single notification per job. */
async function announceHold(db, user, workspaceId, { job, content, gate, now }) {
  const expired = gate.status === "expired";
  await audit(
    db,
    user,
    workspaceId,
    expired ? "publishing.expired" : "publishing.review_required",
    "PublishingJob",
    job.id,
    gate.code,
  );
  await logActivity(db, user, workspaceId, {
    type: "publishing",
    description: expired
      ? "A queued post passed its publishing window and was held for review"
      : `A queued post was held for review: ${clip(gate.message, 120)}`,
    entityType: "PublishingJob",
    entityId: job.id,
    status: "warning",
  });
  await safeNotify(db, {
    workspaceId,
    type: "publication_failed",
    title: expired ? "A queued post passed its publishing window" : "A queued post needs review before it can publish",
    body: `${content?.title ?? "A post"} was not published: ${clip(gate.message, 160)}`,
    entityType: "PublishingJob",
    entityId: job.id,
    dedupeKey: `job:${job.id}:${expired ? "expired" : "review"}`,
  });
}

/**
 * Closes a run whose lease expired without a result — a worker that crashed, was
 * killed, or lost its network. The dispatch marker decides the outcome.
 */
export async function settleStalledRun(db, user, workspaceId, job, now = new Date()) {
  const attempt = await latestAttempt(db, workspaceId, job.id);
  const dispatched = wasDispatched(attempt);
  const stamp = now.toISOString();
  const cleared = { claim_token: "", lease_expires_at: "", execution_owner: "" };
  const content = await db.entities.ContentItem.get(job.content_id).catch(() => null);

  if (dispatched) {
    await db.entities.PublishingJob.updateMany(
      { id: job.id, workspace_id: workspaceId, status: "publishing" },
      {
        $set: {
          ...cleared,
          status: "uncertain_delivery",
          error_class: "uncertain",
          error_message:
            "A worker stopped after handing the post to the provider and before the result was recorded. Reconcile this job before retrying.",
        },
      },
    );
    if (attempt) {
      await db.entities.PublishingAttempt.update(attempt.id, {
        status: "uncertain",
        finished_at: stamp,
        error_class: "uncertain",
        error_message: "The worker stopped after dispatch; delivery is unconfirmed.",
      });
    }
    await advanceContent(db, content, "scheduled");
    await safeNotify(db, {
      workspaceId,
      type: "delivery_uncertain",
      title: "A publishing run was interrupted after dispatch",
      body: `${content?.title ?? "A post"} may already be live. Reconcile the delivery before retrying, so the same post is not published twice.`,
      entityType: "PublishingJob",
      entityId: job.id,
      dedupeKey: `job:${job.id}:uncertain`,
    });
    await audit(db, user, workspaceId, "publishing.lease_expired", "PublishingJob", job.id, "dispatched");
    await logActivity(db, user, workspaceId, {
      type: "publishing",
      description: "A publishing run stopped after dispatch — reconcile before retrying",
      entityType: "PublishingJob",
      entityId: job.id,
      status: "warning",
    });
    return { outcome: "uncertain" };
  }

  // No marker: the provider was never called, so re-queueing cannot duplicate a post.
  const attempts = Number(job.attempt_count) || 0;
  const max = Number(job.max_attempts) || 3;
  const exhausted = attempts >= max;

  await db.entities.PublishingJob.updateMany(
    { id: job.id, workspace_id: workspaceId, status: "publishing" },
    {
      $set: {
        ...cleared,
        status: exhausted ? "failed" : "queued",
        error_class: exhausted ? "unknown" : "network",
        error_message: exhausted
          ? "The worker stopped before dispatch and the retry limit is reached."
          : "The worker stopped before dispatch. The job is queued again.",
      },
    },
  );
  if (attempt) {
    await db.entities.PublishingAttempt.update(attempt.id, {
      status: "failed",
      finished_at: stamp,
      error_class: "network",
      error_message: "The worker stopped before dispatch; no request reached the provider.",
    });
  }
  if (exhausted) await advanceContent(db, content, "failed");
  await audit(db, user, workspaceId, "publishing.lease_recovered", "PublishingJob", job.id, exhausted ? "failed" : "requeued");
  await logActivity(db, user, workspaceId, {
    type: "publishing",
    description: "An interrupted publishing run was closed before dispatch; no post was sent",
    entityType: "PublishingJob",
    entityId: job.id,
    status: exhausted ? "failed" : "warning",
  });

  return { outcome: exhausted ? "failed" : "requeued" };
}

/**
 * One execution of one job.
 *
 * Order matters: guard → claim → re-verify the account → resolve a credential →
 * record dispatch intent → call the provider → write the result only while the claim
 * is still held.
 */
export async function runJob(db, user, workspaceId, jobId, { origin = "manual", system = false, now = new Date() } = {}) {
  let job = system ? await loadScopedJob(db, workspaceId, jobId) : await loadJob(db, user, workspaceId, jobId, { write: true });

  if (job.status === "publishing") {
    if (!leaseExpired(job)) {
      throw new Error("This job is already running. Wait for the attempt to finish or for its lease to expire.");
    }
    const settled = await settleStalledRun(db, user, workspaceId, job);
    if (settled.outcome === "uncertain") {
      throw new Error(
        "An interrupted run may already have published this post. Reconcile it before retrying — a blind retry could publish twice.",
      );
    }
    if (settled.outcome === "failed") {
      throw new Error("An interrupted run used the last attempt. Queue the post again.");
    }
    job = await db.entities.PublishingJob.get(job.id);
  }

  if (job.status === "uncertain_delivery") {
    throw new Error(
      "The previous attempt has an uncertain outcome. Reconcile it before retrying — a blind retry could publish the same post twice.",
    );
  }
  if (!RUNNABLE_STATUSES.includes(job.status)) {
    throw new Error(`A ${jobStatusMeta(job.status).label.toLowerCase()} job cannot be executed.`);
  }

  const attempts = Number(job.attempt_count) || 0;
  const maxAttempts = Number(job.max_attempts) || 3;
  if (attempts >= maxAttempts) {
    throw new Error("This job reached its retry limit. Reconcile or cancel it, then queue a new post.");
  }

  const connection = await db.entities.SocialConnection.get(job.connection_id).catch(() => null);
  if (!connection || connection.workspace_id !== workspaceId) throw new Error("Account not found in this workspace.");
  if (connection.status !== "connected") {
    await db.entities.PublishingJob.updateMany(
      { id: job.id, workspace_id: workspaceId, status: job.status },
      {
        $set: {
          status: "connection_expired",
          error_class: "auth",
          error_message: "The account is not connected. Reconnect it, then retry this job.",
        },
      },
    );
    throw new Error("The account is not connected. Reconnect it, then retry this job.");
  }

  let content = await db.entities.ContentItem.get(job.content_id).catch(() => null);
  const validation = content
    ? validateForConnection({ connection, content })
    : { ok: false, errors: [{ message: "The content for this job no longer exists." }] };
  if (!validation.ok) {
    const message = clip(validation.errors[0]?.message ?? "This content cannot be published.", 400);
    await db.entities.PublishingJob.updateMany(
      { id: job.id, workspace_id: workspaceId, status: job.status },
      { $set: { status: "failed", error_class: "validation", error_message: message } },
    );
    await advanceContent(db, content, "failed");
    await audit(db, user, workspaceId, "publishing.rejected", "PublishingJob", job.id, message);
    throw new Error(message);
  }

  // Freshness: the post a human approved is the post that may be sent. If the content or the
  // account changed after this job was queued, nothing is dispatched and the job says why.
  const freshness = freshnessCheck({ job, content, connection });
  if (!freshness.ok) {
    const message = clip(freshness.message, 400);
    await db.entities.PublishingJob.updateMany(
      { id: job.id, workspace_id: workspaceId, status: job.status },
      {
        $set: {
          status: "failed",
          error_class: "validation",
          error_message: message,
          next_retry_at: "",
          freshness_state: freshness.code,
          freshness_checked_at: new Date().toISOString(),
        },
      },
    );
    await audit(db, user, workspaceId, "publishing.stale_blocked", "PublishingJob", job.id, freshness.code);
    await logActivity(db, user, workspaceId, {
      type: "publishing",
      description: `Publish blocked: ${message}`,
      entityType: "PublishingJob",
      entityId: job.id,
      status: "warning",
    });
    await safeNotify(db, {
      workspaceId,
      type: "publication_failed",
      title: "A queued post was not sent",
      body: `${content?.title ?? "A post"} was not published: ${clip(freshness.message, 160)}`,
      entityType: "PublishingJob",
      entityId: job.id,
      dedupeKey: `job:${job.id}:stale`,
    });
    throw new Error(message);
  }

  // Approval and window. A post whose approval does not cover the current version, or a job
  // that is past its publishing window, is held for an explicit reschedule — never sent late
  // and never sent on an approval it no longer has.
  const gate = dispatchGate({ job, content, connection, now });
  if (!gate.ok) {
    await db.entities.PublishingJob.updateMany(
      { id: job.id, workspace_id: workspaceId, status: job.status },
      {
        $set: {
          status: gate.status,
          error_class: "validation",
          error_message: clip(gate.message, 400),
          next_retry_at: "",
          claim_token: "",
          lease_expires_at: "",
          execution_owner: "",
          freshness_state: gate.status === "expired" ? "expired" : (job.freshness_state ?? "unchecked"),
          freshness_checked_at: now.toISOString(),
        },
      },
    );
    await announceHold(db, user, workspaceId, { job, content, gate, now });
    throw new Error(gate.message);
  }

  const token = newRef();
  const startedAt = new Date(now.getTime());
  const attemptNumber = attempts + 1;

  const claim = await db.entities.PublishingJob.updateMany(
    {
      id: job.id,
      workspace_id: workspaceId,
      status: job.status,
      ...(job.claim_token ? { claim_token: job.claim_token } : { $or: [{ claim_token: null }, { claim_token: "" }] }),
    },
    {
      $set: {
        status: "publishing",
        claim_token: token,
        lease_expires_at: new Date(startedAt.getTime() + LEASE_MS).toISOString(),
        execution_owner: user.id,
        attempt_count: attemptNumber,
        last_attempt_at: startedAt.toISOString(),
        error_class: "none",
        error_message: "",
        next_retry_at: "",
        freshness_state: freshness.code,
        freshness_checked_at: startedAt.toISOString(),
      },
    },
  );
  if (!claim?.updated) throw new Error("This job is already running. Wait for it to finish.");

  const release = (patch) =>
    db.entities.PublishingJob.updateMany(
      { id: job.id, workspace_id: workspaceId, claim_token: token },
      { $set: { claim_token: "", lease_expires_at: "", execution_owner: "", ...patch } },
    );

  // The account may have been disconnected or expired between the claim and dispatch.
  const freshConnection = await db.entities.SocialConnection.get(job.connection_id).catch(() => null);
  if (!freshConnection || freshConnection.workspace_id !== workspaceId || freshConnection.status !== "connected") {
    await release({
      status: "connection_expired",
      error_class: "auth",
      error_message: "The account was disconnected after this job was claimed. Nothing was published.",
    });
    throw new Error("The account is not connected. Reconnect it, then retry this job.");
  }

  let credential = await resolveCredential({ db, connection: freshConnection, workspaceId, user });
  if (!credential.ok) {
    const mapped = outcomeForCredentialFailure(credential.code);
    await release({ status: mapped.status, error_class: mapped.errorClass, error_message: clip(credential.message, 400) });
    await audit(db, user, workspaceId, "publishing.credential_refused", "PublishingJob", job.id, credential.code);
    throw new Error(credential.message);
  }

  // Renew before dispatch when the provider supports it. A renewal that cannot run leaves
  // the stored credential untouched and the post unsent — never half-rotated.
  const renewed = await ensureFreshCredential({ db, workspaceId, connection: freshConnection, user });
  if (!renewed.ok) {
    if (renewed.code === "refresh_in_progress") {
      await release({ status: "queued", error_class: "none", error_message: clip(renewed.message, 400) });
    } else {
      const mapped = outcomeForCredentialFailure(renewed.code);
      await release({ status: mapped.status, error_class: mapped.errorClass, error_message: clip(renewed.message, 400) });
    }
    await audit(db, user, workspaceId, "publishing.credential_refresh_refused", "PublishingJob", job.id, renewed.code);
    throw new Error(renewed.message);
  }
  if (renewed.renewed) credential = renewed.credential;

  const attempt = await db.entities.PublishingAttempt.create({
    workspace_id: workspaceId,
    job_id: job.id,
    attempt_number: attemptNumber,
    status: "running",
    error_class: "none",
    error_message: "",
    external_post_id: "",
    provider_response: "",
    started_at: startedAt.toISOString(),
    finished_at: "",
    duration_ms: 0,
    execution_owner: user.id,
    idempotency_key: job.idempotency_key ?? "",
    created_by_id: user.id,
  });

  const beforeDispatch = await db.entities.PublishingJob.get(job.id);
  if (beforeDispatch.status !== "publishing" || beforeDispatch.claim_token !== token) {
    await db.entities.PublishingAttempt.update(attempt.id, {
      status: "failed",
      finished_at: new Date().toISOString(),
      error_class: "unknown",
      error_message: "Aborted before dispatch: the job was cancelled or taken over.",
    });
    throw new Error("This job was cancelled or taken over before the post was sent. Nothing was published.");
  }

  // Media is resolved before dispatch intent is written: an unavailable asset is a
  // pre-dispatch failure, never an uncertain delivery. Nothing is sent without it.
  let mediaUrls = [];
  if (Array.isArray(content?.media_ids) && content.media_ids.length) {
    const delivery = await resolveDeliveryMedia(db, workspaceId, content.media_ids);
    if (delivery.error) {
      const failedAt = new Date().toISOString();
      await db.entities.PublishingAttempt.update(attempt.id, {
        status: "failed",
        finished_at: failedAt,
        error_class: "validation",
        error_message: clip(delivery.error, 300),
      });
      await db.entities.PublishingJob.updateMany(
        { id: job.id, workspace_id: workspaceId, status: "publishing", claim_token: token },
        {
          $set: {
            status: "failed",
            error_class: "validation",
            error_message: clip(delivery.error, 400),
            claim_token: "",
            lease_expires_at: "",
            execution_owner: "",
          },
        },
      );
      await audit(db, user, workspaceId, "publishing.media_unavailable", "PublishingJob", job.id, delivery.error);
      await safeNotify(db, {
        workspaceId,
        type: "publication_failed",
        title: "A post could not be published",
        body: `${content?.title ?? "A post"} was not sent: ${clip(delivery.error, 160)}`,
        entityType: "PublishingJob",
        entityId: job.id,
        dedupeKey: `job:${job.id}:media`,
      });
      throw new Error(`Nothing was published: ${delivery.error}`);
    }
    mediaUrls = delivery.media.map((m) => m.url);
  }

  // Rechecked immediately before dispatch, against the records as they are now: an edit, an
  // approval that no longer covers the post, a swapped account or an expired window stops the
  // post here — before any intent to send is recorded. The run's own clock is used, so a
  // scheduled execution and a manual one are judged by the same instant.
  const [dispatchContent, dispatchConnection] = await Promise.all([
    db.entities.ContentItem.get(job.content_id).catch(() => null),
    db.entities.SocialConnection.get(job.connection_id).catch(() => null),
  ]);
  const dispatchAt = new Date(now.getTime());
  const dispatchFreshness = freshnessCheck({ job, content: dispatchContent, connection: dispatchConnection });
  const dispatchVerdict = dispatchFreshness.ok
    ? dispatchGate({ job, content: dispatchContent, connection: dispatchConnection, now: dispatchAt })
    : { ok: false, status: "failed", code: dispatchFreshness.code, message: dispatchFreshness.message };

  if (!dispatchVerdict.ok) {
    await db.entities.PublishingAttempt.update(attempt.id, {
      status: "failed",
      finished_at: dispatchAt.toISOString(),
      duration_ms: Math.max(0, dispatchAt.getTime() - startedAt.getTime()),
      error_class: "validation",
      error_message: clip(dispatchVerdict.message, 300),
    });
    await db.entities.PublishingJob.updateMany(
      { id: job.id, workspace_id: workspaceId, status: "publishing", claim_token: token },
      {
        $set: {
          status: dispatchVerdict.status,
          error_class: "validation",
          error_message: clip(dispatchVerdict.message, 400),
          next_retry_at: "",
          claim_token: "",
          lease_expires_at: "",
          execution_owner: "",
          freshness_state: dispatchVerdict.status === "expired" ? "expired" : dispatchFreshness.code,
          freshness_checked_at: dispatchAt.toISOString(),
        },
      },
    );
    await announceHold(db, user, workspaceId, {
      job,
      content: dispatchContent,
      gate: dispatchVerdict,
      now: dispatchAt,
    });
    throw new Error(`Nothing was published: ${dispatchVerdict.message}`);
  }
  content = dispatchContent;

  // Write-ahead intent. From here on an interruption is an uncertain delivery.
  await db.entities.PublishingAttempt.update(attempt.id, {
    provider_response: JSON.stringify({
      phase: DISPATCH_MARKER,
      at: new Date().toISOString(),
      strategy: credential.strategy,
      simulated: credential.simulated,
    }).slice(0, 500),
  });

  content = await advanceContent(db, content, "publishing");

  let result;
  try {
    // One dispatch point for every provider. The adapter layer decides whether this is a
    // simulation account or a real one, and refuses real delivery unless the server-side
    // feature flag is on. Media arrives as time-limited signed URLs resolved above.
    result = await deliver({
      connection: freshConnection,
      job: { ...job, attempt_count: attemptNumber },
      content,
      credential,
      mediaUrls,
    });
  } catch (error) {
    result = {
      outcome: "failed",
      errorClass: "unknown",
      retryable: true,
      message: clip(error?.message, 300) || "The adapter failed before reporting an outcome.",
      externalId: "",
      response: null,
    };
  }

  const finishedAt = new Date().toISOString();
  const duration = Math.max(0, Date.now() - startedAt.getTime());
  const response = result.response ? JSON.stringify(result.response).slice(0, 1000) : "";

  /** Writes the terminal state only while this worker still owns the claim. */
  const finish = (fields) =>
    db.entities.PublishingJob.updateMany(
      { id: job.id, workspace_id: workspaceId, status: "publishing", claim_token: token },
      { $set: { claim_token: "", lease_expires_at: "", execution_owner: "", ...fields } },
    );

  const lostOwnership = async (delivered) => {
    await db.entities.PublishingAttempt.update(attempt.id, {
      status: "uncertain",
      finished_at: finishedAt,
      duration_ms: duration,
      error_class: "uncertain",
      error_message: "The post was sent, but the job was cancelled or taken over before the result could be recorded.",
      external_post_id: delivered ? result.externalId : "",
      provider_response: response,
    });
    await audit(db, user, workspaceId, "publishing.ownership_lost", "PublishingJob", job.id, origin);
    throw new Error(
      "The post was sent, but this job was cancelled or taken over before the result could be recorded. Reconcile it before doing anything else.",
    );
  };

  if (result.outcome === "succeeded") {
    const written = await finish({
      status: "published",
      external_post_id: result.externalId,
      provider_response: response,
      published_at: finishedAt,
      error_class: "none",
      error_message: "",
    });
    if (!written?.updated) return lostOwnership(true);

    await db.entities.PublishingAttempt.update(attempt.id, {
      status: "succeeded",
      finished_at: finishedAt,
      duration_ms: duration,
      external_post_id: result.externalId,
      provider_response: response,
    });
    await advanceContent(db, content, "published", { published_at: finishedAt });
    await db.entities.SocialConnection.update(freshConnection.id, { last_synced_at: finishedAt });
    await audit(db, user, workspaceId, "publishing.published", "PublishingJob", job.id, result.externalId);
    await logActivity(db, user, workspaceId, {
      type: "publishing",
      description: `${result.response?.simulated === false ? "Publication" : "Simulated publication"} confirmed (${clip(result.externalId, 40)})`,
      entityType: "PublishingJob",
      entityId: job.id,
    });
    await safeNotify(db, {
      workspaceId,
      type: "publication_succeeded",
      // A simulated run is not a real publication: the wording must not claim a delivery
      // to Facebook or Instagram, and the reference carries the simulator's own prefix.
      title:
        result.response?.simulated === false
          ? "A scheduled post was published"
          : "A simulated post run completed",
      body:
        result.response?.simulated === false
          ? `${content?.title ?? "A post"} was delivered to ${freshConnection.display_name || freshConnection.provider}. Reference ${clip(result.externalId, 40)}.`
          : `${content?.title ?? "A post"} was simulated for ${freshConnection.display_name || freshConnection.provider}. Nothing was sent to the provider. Reference ${clip(result.externalId, 40)}.`,
      entityType: "PublishingJob",
      entityId: job.id,
      dedupeKey: `job:${job.id}:published`,
    });
    return publicJob(await db.entities.PublishingJob.get(job.id));
  }

  if (result.outcome === "uncertain") {
    const written = await finish({
      status: "uncertain_delivery",
      error_class: "uncertain",
      error_message: clip(result.message, 400),
    });
    if (!written?.updated) return lostOwnership(true);

    await db.entities.PublishingAttempt.update(attempt.id, {
      status: "uncertain",
      finished_at: finishedAt,
      duration_ms: duration,
      error_class: "uncertain",
      error_message: clip(result.message, 400),
      provider_response: response,
    });
    await audit(db, user, workspaceId, "publishing.uncertain", "PublishingJob", job.id, result.message);
    await logActivity(db, user, workspaceId, {
      type: "publishing",
      description: "Simulated delivery was not confirmed — reconcile before retrying",
      entityType: "PublishingJob",
      entityId: job.id,
      status: "warning",
    });
    await safeNotify(db, {
      workspaceId,
      type: "delivery_uncertain",
      title: "A delivery outcome is unconfirmed",
      body: `${content?.title ?? "A post"} may already be live. Review the delivery before retrying, so the same post is not published twice.`,
      entityType: "PublishingJob",
      entityId: job.id,
      dedupeKey: `job:${job.id}:uncertain`,
    });
    return publicJob(await db.entities.PublishingJob.get(job.id));
  }

  const status = result.errorClass === "auth" ? "connection_expired" : result.retryable ? "retry_required" : "failed";
  const written = await finish({
    status,
    error_class: result.errorClass ?? "unknown",
    error_message: clip(result.message, 400),
    next_retry_at: result.retryable ? new Date(Date.now() + RETRY_DELAY_MS).toISOString() : "",
  });
  if (!written?.updated) return lostOwnership(false);

  await db.entities.PublishingAttempt.update(attempt.id, {
    status: "failed",
    finished_at: finishedAt,
    duration_ms: duration,
    error_class: result.errorClass ?? "unknown",
    error_message: clip(result.message, 400),
    provider_response: response,
  });

  if (status === "connection_expired") {
    await db.entities.SocialConnection.update(freshConnection.id, {
      status: "expired",
      last_validated_at: finishedAt,
      last_error: clip(result.message, 300),
    });
  } else if (status === "failed") {
    await advanceContent(db, content, "failed");
  } else {
    await advanceContent(db, content, "scheduled");
  }

  await audit(db, user, workspaceId, `publishing.${status}`, "PublishingJob", job.id, result.message);
  await logActivity(db, user, workspaceId, {
    type: "publishing",
    description: `Publish ${status.replace(/_/g, " ")}: ${clip(result.message, 120)}`,
    entityType: "PublishingJob",
    entityId: job.id,
    status: status === "failed" || status === "connection_expired" ? "failed" : "warning",
  });

  const exhausted = status === "retry_required" && attemptNumber >= maxAttempts;
  if (status === "connection_expired") {
    await safeNotify(db, {
      workspaceId,
      type: "reconnection_required",
      title: "A social account needs reconnecting",
      body: `${freshConnection.display_name || freshConnection.provider} refused the authorization. Reconnect it, then retry the affected posts.`,
      entityType: "SocialConnection",
      entityId: freshConnection.id,
      dedupeKey: `conn:${freshConnection.id}:expired`,
    });
  } else if (exhausted) {
    await safeNotify(db, {
      workspaceId,
      type: "retry_exhausted",
      title: "A post used its last retry",
      body: `${content?.title ?? "A post"} failed ${attemptNumber} times. Review the error and queue it again when the cause is fixed.`,
      entityType: "PublishingJob",
      entityId: job.id,
      dedupeKey: `job:${job.id}:exhausted`,
    });
  } else if (status === "failed") {
    await safeNotify(db, {
      workspaceId,
      type: "publication_failed",
      title: "A post could not be published",
      body: `${content?.title ?? "A post"} failed permanently: ${clip(result.message, 160)}`,
      entityType: "PublishingJob",
      entityId: job.id,
      dedupeKey: `job:${job.id}:failed`,
    });
  }

  return publicJob(await db.entities.PublishingJob.get(job.id));
}

/**
 * Sweeps jobs whose lease expired. Safe to call at any time and from several
 * workers at once: each settlement is a conditional write on `publishing`.
 */
export async function recoverStalledJobs(db, user, workspaceId, { limit = 25 } = {}) {
  const membership = await membershipFor(db, user.id, workspaceId);
  assertCanWrite(membership);

  const rows = await all(
    db.entities.PublishingJob,
    { workspace_id: workspaceId, status: "publishing" },
    { sort: "lease_expires_at", limit },
  );

  const recovered = [];
  for (const job of rows) {
    if (!leaseExpired(job)) continue;
    const settled = await settleStalledRun(db, user, workspaceId, job);
    recovered.push({ job_id: job.id, outcome: settled.outcome });
  }
  return { examined: rows.length, recovered };
}

/**
 * Scheduled execution: settles interrupted runs, then executes every job that is due.
 * Two drains running at once cannot both deliver a job — the loser fails the claim.
 */
export async function runDueJobs(db, user, workspaceId, { limit = 5, now = new Date() } = {}) {
  const membership = await membershipFor(db, user.id, workspaceId);
  assertCanWrite(membership);

  const recovery = await recoverStalledJobs(db, user, workspaceId);

  const due = await all(
    db.entities.PublishingJob,
    { workspace_id: workspaceId, status: { $in: RUNNABLE_STATUSES }, scheduled_for: { $lte: now.toISOString() } },
    { sort: "scheduled_for", limit: 50 },
  );

  const ready = due
    .filter((job) => !job.next_retry_at || new Date(job.next_retry_at).getTime() <= now.getTime())
    .slice(0, limit);

  const delivered = [];
  const skipped = [];
  for (const job of ready) {
    try {
      const result = await runJob(db, user, workspaceId, job.id, { origin: "scheduled", now });
      delivered.push({ job_id: job.id, status: result.status });
    } catch (error) {
      skipped.push({ job_id: job.id, reason: clip(error?.message, 200) });
    }
  }

  return { recovery, examined: ready.length, delivered, skipped };
}

/**
 * Queues another attempt of the same job.
 *
 * A retry is not an approval. It reuses the snapshot and the approval the job already
 * carries, so it can only proceed while the post still matches both; anything edited in the
 * meantime has to be approved and queued again as a new decision. The publishing window is
 * not extended either — a job that ran out of time is expired, not retryable.
 */
export async function retryJob(db, user, workspaceId, jobId, { now = new Date() } = {}) {
  const job = await loadJob(db, user, workspaceId, jobId, { write: true });

  if (job.status === "uncertain_delivery") {
    throw new Error(
      "This job has an uncertain outcome. Reconcile it first — retrying now could publish the same post twice.",
    );
  }
  if (job.status === "publishing" && !leaseExpired(job)) {
    throw new Error("This job is running. Wait for the attempt to finish or for its lease to expire.");
  }
  if (needsReschedule(job)) {
    throw new Error(
      "This job is past its publishing window or lacks the approval it needs, so it cannot be retried. Review the post and reschedule the job explicitly.",
    );
  }
  if (!canRetryJob(job)) {
    throw new Error(
      job.status === "published"
        ? "This post is already published."
        : "This job cannot be retried: it reached its attempt limit or is in a state that does not allow a retry.",
    );
  }

  const [content, connection] = await Promise.all([
    db.entities.ContentItem.get(job.content_id).catch(() => null),
    db.entities.SocialConnection.get(job.connection_id).catch(() => null),
  ]);

  const freshness = freshnessCheck({ job, content, connection });
  if (!freshness.ok) {
    throw new Error(
      `${freshness.message} A retry does not approve edits: approve the current version and queue the post again.`,
    );
  }

  const approval = approvalState({ job, content });
  if ((job.mode ?? "simulation") === "live" && !approval.ok) {
    throw new Error(`This job cannot be retried. ${approval.message}`);
  }

  const timing = timeFreshness(job, now);
  if (!timing.ok) {
    await db.entities.PublishingJob.updateMany(
      { id: job.id, workspace_id: workspaceId, status: job.status },
      {
        $set: {
          status: "expired",
          error_class: "validation",
          error_message: clip(timing.message, 400),
          next_retry_at: "",
          freshness_state: "expired",
          freshness_checked_at: now.toISOString(),
        },
      },
    );
    await announceHold(db, user, workspaceId, {
      job,
      content,
      gate: { status: "expired", code: "expired", message: timing.message },
      now,
    });
    throw new Error(timing.message);
  }

  const retried = await db.entities.PublishingJob.updateMany(
    { id: job.id, workspace_id: workspaceId, status: job.status },
    {
      $set: {
        status: "queued",
        next_retry_at: "",
        error_message: "",
        freshness_state: "fresh",
        freshness_checked_at: now.toISOString(),
      },
    },
  );
  if (!retried?.updated) throw new Error("This job changed while it was being retried. Reload and try again.");

  await audit(
    db,
    user,
    workspaceId,
    "publishing.retried",
    "PublishingJob",
    job.id,
    `attempt ${Number(job.attempt_count) || 0}, approval ${clip(job.approval_fingerprint, 8) || "none"}`,
  );
  return publicJob(await db.entities.PublishingJob.get(job.id));
}

/**
 * Explicit authorisation to publish a job that was held for review.
 *
 * This is the only way out of `expired` or `review_required`: an authorised member restates
 * when the post should go out, and the job is re-bound to the content as it stands now — a
 * fresh snapshot, the current approval, the verified destination and a new window. The
 * original record and every attempt row stay in place; only the delivery intent is renewed.
 */
export async function rescheduleJob(
  db,
  user,
  workspaceId,
  { jobId, scheduled_for, max_delay_hours, publish_deadline, now = new Date() },
) {
  const job = await loadJob(db, user, workspaceId, jobId, { write: true });
  if (hasLiveLease(job)) {
    throw new Error("This job is being published right now and cannot be rescheduled until the attempt ends.");
  }
  if (!canRescheduleJob(job)) {
    throw new Error(`A ${jobStatusMeta(job.status).label.toLowerCase()} job cannot be rescheduled.`);
  }

  const when = new Date(scheduled_for);
  if (Number.isNaN(when.getTime())) throw new Error("Choose a valid date and time.");

  const [content, connection] = await Promise.all([
    db.entities.ContentItem.get(job.content_id).catch(() => null),
    db.entities.SocialConnection.get(job.connection_id).catch(() => null),
  ]);
  if (!content || content.workspace_id !== workspaceId) {
    throw new Error("The content for this job no longer exists in this workspace.");
  }
  if (!connection || connection.workspace_id !== workspaceId) {
    throw new Error("The account for this job no longer exists in this workspace.");
  }
  if (connection.status !== "connected") {
    throw new Error("The account is not connected. Reconnect it before rescheduling this job.");
  }

  const live = (job.mode ?? connection.mode ?? "simulation") === "live";
  const approval = approvalState({ job: {}, content });
  if (live && !approval.ok) {
    throw new Error(`A real publication needs an approval that covers the current version. ${approval.message}`);
  }

  const policy = Number(max_delay_hours) === 0 ? "whenever" : "max_delay";
  const requestedHours = Number(max_delay_hours);
  const hours =
    policy === "whenever"
      ? 0
      : Math.min(
          MAX_DELAY_LIMIT_HOURS,
          Math.max(
            1,
            Number.isFinite(requestedHours)
              ? requestedHours
              : Number(job.max_delay_hours) || DEFAULT_MAX_DELAY_HOURS,
          ),
        );

  const deadline = publish_deadline ? new Date(publish_deadline) : null;
  if (deadline && Number.isNaN(deadline.getTime())) throw new Error("Choose a valid publishing deadline.");
  if (deadline && deadline.getTime() <= when.getTime()) {
    throw new Error("The publishing deadline must be later than the scheduled time.");
  }

  const snapshot = contentSnapshot(content);
  const idempotencyKey = `pub_${fingerprint(`${content.id}:${snapshot}:${connection.id}:${when.toISOString()}`)}`;
  const clash = await all(
    db.entities.PublishingJob,
    { workspace_id: workspaceId, idempotency_key: idempotencyKey },
    { limit: 2 },
  );
  if (clash.some((row) => row.id !== job.id)) {
    throw new Error("A publishing job already exists for this content, account and time.");
  }

  const renewed = await db.entities.PublishingJob.updateMany(
    { id: job.id, workspace_id: workspaceId, status: job.status },
    {
      $set: {
        status: "queued",
        scheduled_for: when.toISOString(),
        idempotency_key: idempotencyKey,
        attempt_count: 0,
        next_retry_at: "",
        error_class: "none",
        error_message: "",
        content_fingerprint: snapshot,
        connection_account_id: connectionIdentity(connection),
        approval_fingerprint: content.approved_fingerprint ?? "",
        approval_version: Number(content.approved_version) || 0,
        destination_verified_at: now.toISOString(),
        freshness_policy: policy,
        max_delay_hours: hours,
        publish_deadline: deadline ? deadline.toISOString() : "",
        freshness_state: "fresh",
        freshness_checked_at: now.toISOString(),
      },
    },
  );
  if (!renewed?.updated) throw new Error("This job changed while it was being rescheduled. Reload and try again.");

  await advanceContent(db, content, "scheduled", { scheduled_for: when.toISOString() });
  await audit(
    db,
    user,
    workspaceId,
    "publishing.rescheduled",
    "PublishingJob",
    job.id,
    `${job.status} → ${when.toISOString()} (${policy === "whenever" ? "whenever available" : `${hours}h window`})`,
  );
  await logActivity(db, user, workspaceId, {
    type: "publishing",
    description: "A held publishing job was rescheduled by the workspace",
    entityType: "PublishingJob",
    entityId: job.id,
  });
  return publicJob(await db.entities.PublishingJob.get(job.id));
}

export async function cancelJob(db, user, workspaceId, jobId) {
  const job = await loadJob(db, user, workspaceId, jobId, { write: true });
  if (hasLiveLease(job)) {
    throw new Error("This job is being published right now and cannot be cancelled until the attempt ends.");
  }
  if (!canCancelJob(job)) throw new Error("This job can no longer be cancelled.");

  // Conditional on the observed state and claim: a worker that owns a live lease is
  // never overruled, and a worker that lost it cannot resurrect the job afterwards.
  const cancelled = await db.entities.PublishingJob.updateMany(
    { id: job.id, workspace_id: workspaceId, status: job.status, claim_token: job.claim_token ?? "" },
    {
      $set: {
        status: "cancelled",
        claim_token: "",
        lease_expires_at: "",
        execution_owner: "",
        error_message: "Cancelled by the workspace.",
      },
    },
  );
  if (!cancelled?.updated) throw new Error("This job changed while it was being cancelled. Reload and try again.");

  const content = await db.entities.ContentItem.get(job.content_id).catch(() => null);
  await advanceContent(db, content, "cancelled");
  await audit(db, user, workspaceId, "publishing.cancelled", "PublishingJob", job.id, job.status);
  return publicJob(await db.entities.PublishingJob.get(job.id));
}

/**
 * Resolves an uncertain delivery. Only an explicit human decision can move a job
 * out of `uncertain_delivery`, which is what stops a retry from duplicating a post
 * that may already be live.
 */
export async function reconcileJob(db, user, workspaceId, { jobId, outcome, externalPostId }) {
  const job = await loadJob(db, user, workspaceId, jobId, { write: true });
  if (job.status !== "uncertain_delivery") {
    throw new Error("Only a job with an uncertain delivery can be reconciled.");
  }

  const delivered = outcome === "published";
  const externalId = delivered ? clip(externalPostId, 120) || `manual_${fingerprint(job.idempotency_key || job.id)}` : "";
  const now = new Date().toISOString();

  const updated = await db.entities.PublishingJob.updateMany(
    { id: job.id, workspace_id: workspaceId, status: "uncertain_delivery" },
    {
      $set: {
        status: delivered ? "published" : "failed",
        external_post_id: externalId,
        published_at: delivered ? now : "",
        error_class: delivered ? "none" : "unknown",
        error_message: delivered ? "" : "Reconciled by the workspace: the post was not delivered.",
        claim_token: "",
        lease_expires_at: "",
        execution_owner: "",
      },
    },
  );
  if (!updated?.updated) throw new Error("This job changed while it was being reconciled. Reload and try again.");

  await db.entities.PublishingAttempt.create({
    workspace_id: workspaceId,
    job_id: job.id,
    attempt_number: Number(job.attempt_count) || 1,
    status: delivered ? "succeeded" : "failed",
    error_class: delivered ? "none" : "unknown",
    error_message: delivered ? "Reconciled as delivered." : "Reconciled as not delivered.",
    external_post_id: externalId,
    provider_response: JSON.stringify({ reconciled: true, outcome, at: now }).slice(0, 500),
    started_at: now,
    finished_at: now,
    duration_ms: 0,
    execution_owner: user.id,
    idempotency_key: job.idempotency_key ?? "",
    created_by_id: user.id,
  });

  const content = await db.entities.ContentItem.get(job.content_id).catch(() => null);
  if (delivered) await advanceContent(db, content, "published", { published_at: now });
  else await advanceContent(db, content, "failed");

  await audit(db, user, workspaceId, "publishing.reconciled", "PublishingJob", job.id, outcome);
  await logActivity(db, user, workspaceId, {
    type: "publishing",
    description: delivered
      ? "Uncertain delivery reconciled as published"
      : "Uncertain delivery reconciled as not published",
    entityType: "PublishingJob",
    entityId: job.id,
    status: delivered ? "success" : "warning",
  });

  return publicJob(await db.entities.PublishingJob.get(job.id));
}
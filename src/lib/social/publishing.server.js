import { STATUS_TRANSITIONS } from "@/lib/content-meta";
import { all, assertCanWrite, audit, clip, logActivity, membershipFor } from "@/lib/workspace.server";
import { PUBLISH_SCENARIOS } from "./lifecycle";
import { fingerprint } from "./simulation.server";
import { validateForConnection } from "./validation";
import {
  DEFAULT_MAX_DELAY_HOURS,
  MAX_DELAY_LIMIT_HOURS,
  connectionIdentity,
  contentSnapshot,
  freshnessWindow,
} from "./freshness";
import { approvalState } from "./approval";

/**
 * Publishing queue: scheduling, reads and validation preview.
 *
 * A job is the unit of delivery; an attempt is one execution of it (see
 * publishing-runner.server.js). Two rules live here:
 *  - the same content, account and scheduled time produce the same idempotency
 *    key, so a duplicate submission cannot create a second delivery;
 *  - content only moves to a status the existing lifecycle allows.
 */

export function publicJob(row, extras = {}) {
  return {
    id: row.id,
    workspace_id: row.workspace_id,
    content_id: row.content_id,
    connection_id: row.connection_id,
    provider: row.provider ?? "simulation",
    simulated_platform: row.simulated_platform ?? "",
    mode: row.mode ?? "simulation",
    status: row.status,
    scheduled_for: row.scheduled_for ?? "",
    idempotency_key: row.idempotency_key ?? "",
    attempt_count: Number(row.attempt_count) || 0,
    max_attempts: Number(row.max_attempts) || 3,
    retry_policy: row.retry_policy ?? "manual",
    next_retry_at: row.next_retry_at ?? "",
    external_post_id: row.external_post_id ?? "",
    error_class: row.error_class ?? "none",
    error_message: row.error_message ?? "",
    published_at: row.published_at ?? "",
    last_attempt_at: row.last_attempt_at ?? "",
    simulation_scenario: row.simulation_scenario ?? "",
    freshness_state: row.freshness_state ?? "unchecked",
    freshness_checked_at: row.freshness_checked_at ?? "",
    freshness_policy: row.freshness_policy ?? (Number(row.max_delay_hours) > 0 ? "max_delay" : "unbounded"),
    max_delay_hours: Number.isFinite(Number(row.max_delay_hours)) ? Number(row.max_delay_hours) : null,
    publish_deadline: row.publish_deadline ?? "",
    // The instant this job stops being publishable, computed from its own stored policy.
    freshness_until: freshnessWindow(row).until?.toISOString?.() ?? "",
    approval_fingerprint: row.approval_fingerprint ?? "",
    approval_version: Number(row.approval_version) || 0,
    destination_verified_at: row.destination_verified_at ?? "",
    lease_active: row.lease_expires_at ? new Date(row.lease_expires_at).getTime() > Date.now() : false,
    created_date: row.created_date,
    updated_date: row.updated_date,
    ...extras,
  };
}

/** Moves the content to the matching status when the transition is legal; never forces one. */
export async function advanceContent(db, content, nextStatus, patch = {}) {
  if (!content) return content;
  if (content.status === nextStatus) return content;
  const allowed = STATUS_TRANSITIONS[content.status] ?? [];
  if (!allowed.includes(nextStatus)) return content;
  return db.entities.ContentItem.update(content.id, {
    ...patch,
    status: nextStatus,
    version: (Number(content.version) || 1) + 1,
  });
}

export async function loadJob(db, userId, workspaceId, jobId, { write = false } = {}) {
  const membership = await membershipFor(db, userId, workspaceId);
  if (write) assertCanWrite(membership);
  const job = await db.entities.PublishingJob.get(jobId);
  if (job.workspace_id !== workspaceId) throw new Error("Publishing job not found in this workspace.");
  return job;
}

export async function scheduleJob(db, user, workspaceId, input) {
  const membership = await membershipFor(db, user.id, workspaceId);
  assertCanWrite(membership);

  const content = await db.entities.ContentItem.get(input.content_id);
  if (content.workspace_id !== workspaceId) throw new Error("Content not found in this workspace.");

  const connection = await db.entities.SocialConnection.get(input.connection_id);
  if (connection.workspace_id !== workspaceId) throw new Error("Account not found in this workspace.");
  if (connection.status !== "connected") {
    throw new Error("This account is not connected. Reconnect it before queueing a post.");
  }

  const mediaIds = Array.isArray(content.media_ids) ? content.media_ids.filter(Boolean) : [];
  const mediaAssets = mediaIds.length
    ? await all(db.entities.MediaAsset, { workspace_id: workspaceId, id: { $in: mediaIds } }, { limit: 10 })
    : [];
  const validation = validateForConnection({ connection, content, media: mediaAssets });
  if (!validation.ok) throw new Error(validation.errors[0]?.message ?? "This content cannot be published to this account.");

  if (!["scheduled", "approved", "draft", "generated"].includes(content.status)) {
    throw new Error(`A ${content.status.replace(/_/g, " ")} item cannot be queued for publishing.`);
  }
  if (content.status !== "scheduled" && !(STATUS_TRANSITIONS[content.status] ?? []).includes("scheduled")) {
    throw new Error(`A ${content.status.replace(/_/g, " ")} item cannot be scheduled.`);
  }

  const when = new Date(input.scheduled_for);
  if (Number.isNaN(when.getTime())) throw new Error("Choose a valid date and time.");
  const scheduledFor = when.toISOString();

  // Delay policy. "Publish whenever available" is expressed as zero hours; otherwise the
  // delay is bounded, and a conservative 24 hour default applies when none is given.
  const policy = Number(input.max_delay_hours) === 0 ? "whenever" : "max_delay";
  const requestedHours = Number(input.max_delay_hours);
  const maxDelayHours =
    policy === "whenever"
      ? 0
      : Math.min(
          MAX_DELAY_LIMIT_HOURS,
          Math.max(1, Number.isFinite(requestedHours) ? requestedHours : DEFAULT_MAX_DELAY_HOURS),
        );

  const deadline = input.publish_deadline ? new Date(input.publish_deadline) : null;
  if (deadline && Number.isNaN(deadline.getTime())) throw new Error("Choose a valid publishing deadline.");
  if (deadline && deadline.getTime() <= when.getTime()) {
    throw new Error("The publishing deadline must be later than the scheduled time.");
  }

  // A real publication must be approved for exactly the version being queued. Simulation
  // jobs publish nothing external, so they keep the lighter snapshot-only rule.
  const live = (connection.mode ?? "simulation") === "live";
  const approval = approvalState({ job: {}, content });
  if (live && !approval.ok) {
    throw new Error(`A real publication needs an approval that covers the current version. ${approval.message}`);
  }

  // The digest of what would actually be posted, taken now. It is part of the idempotency
  // key so a re-queued post whose text or media changed is a different submission, while a
  // double click on the same version is still refused.
  const snapshot = contentSnapshot(content);
  const idempotencyKey = `pub_${fingerprint(`${content.id}:${snapshot}:${connection.id}:${scheduledFor}`)}`;
  const duplicate = await all(
    db.entities.PublishingJob,
    { workspace_id: workspaceId, idempotency_key: idempotencyKey },
    { limit: 1 },
  );
  if (duplicate.length) throw new Error("A publishing job already exists for this content, account and time.");

  const active = await all(
    db.entities.PublishingJob,
    { workspace_id: workspaceId, content_id: content.id, status: { $in: ["queued", "publishing", "retry_required"] } },
    { limit: 1 },
  );
  if (active.length) throw new Error("This content already has a publishing job waiting to run.");

  const delivered = await all(
    db.entities.PublishingJob,
    { workspace_id: workspaceId, content_id: content.id, connection_id: connection.id, status: "published" },
    { limit: 1 },
  );
  if (delivered.length) throw new Error("This content is already published to this account.");

  const scenario = PUBLISH_SCENARIOS.some((s) => s.id === input.simulation_scenario)
    ? input.simulation_scenario
    : "success";

  const job = await db.entities.PublishingJob.create({
    workspace_id: workspaceId,
    content_id: content.id,
    connection_id: connection.id,
    provider: connection.provider,
    simulated_platform: connection.simulated_platform ?? "",
    mode: connection.mode ?? "simulation",
    status: "queued",
    scheduled_for: scheduledFor,
    idempotency_key: idempotencyKey,
    attempt_count: 0,
    max_attempts: 3,
    retry_policy: "manual",
    next_retry_at: "",
    claim_token: "",
    lease_expires_at: "",
    execution_owner: "",
    external_post_id: "",
    provider_response: "",
    error_class: "none",
    error_message: "",
    simulation_scenario: scenario,
    content_fingerprint: snapshot,
    connection_account_id: connectionIdentity(connection),
    freshness_state: "fresh",
    freshness_checked_at: new Date().toISOString(),
    freshness_policy: policy,
    max_delay_hours: maxDelayHours,
    publish_deadline: deadline ? deadline.toISOString() : "",
    approval_fingerprint: content.approved_fingerprint ?? "",
    approval_version: Number(content.approved_version) || 0,
    // The account was read in this request and its identity is stored above, so the
    // destination is verified for this job rather than assumed.
    destination_verified_at: new Date().toISOString(),
    created_by_id: user.id,
  });

  let updatedContent = await advanceContent(db, content, "scheduled", { scheduled_for: scheduledFor });
  if (content.status === "scheduled") {
    updatedContent = await db.entities.ContentItem.update(content.id, {
      scheduled_for: scheduledFor,
      version: (Number(content.version) || 1) + 1,
    });
  }

  await audit(
    db,
    user,
    workspaceId,
    "publishing.queued",
    "PublishingJob",
    job.id,
    `${clip(content.title, 80)} → ${clip(connection.display_name, 40)} (${scenario})`,
  );
  await logActivity(db, user, workspaceId, {
    type: "publishing",
    description: `Post queued for ${clip(connection.display_name, 60)} (simulation, scenario: ${scenario.replace(/_/g, " ")})`,
    entityType: "PublishingJob",
    entityId: job.id,
  });

  return {
    job: publicJob(job, { content_title: content.title ?? "", connection_name: connection.display_name ?? "" }),
    validation,
    content_status: updatedContent?.status ?? content.status,
  };
}

export async function listJobs(db, userId, workspaceId, opts = {}) {
  await membershipFor(db, userId, workspaceId);
  const query = { workspace_id: workspaceId };
  if (opts.status) query.status = opts.status;
  if (opts.statuses?.length) query.status = { $in: opts.statuses };
  if (opts.from || opts.to) {
    query.scheduled_for = {};
    if (opts.from) query.scheduled_for.$gte = opts.from;
    if (opts.to) query.scheduled_for.$lte = opts.to;
  }
  const jobs = await all(db.entities.PublishingJob, query, { sort: "-created_date", limit: opts.limit ?? 100 });

  const [contents, connections, brands] = await Promise.all([
    all(db.entities.ContentItem, { workspace_id: workspaceId }, { limit: 300 }),
    all(db.entities.SocialConnection, { workspace_id: workspaceId }, { limit: 50 }),
    all(db.entities.Brand, { workspace_id: workspaceId }, { limit: 100 }),
  ]);
  const titleById = Object.fromEntries(contents.map((c) => [c.id, c.title ?? ""]));
  const platformById = Object.fromEntries(contents.map((c) => [c.id, c.platform ?? ""]));
  const brandById = Object.fromEntries(contents.map((c) => [c.id, c.brand_id ?? ""]));
  const nameById = Object.fromEntries(connections.map((c) => [c.id, c.display_name ?? ""]));
  const brandName = Object.fromEntries(brands.map((b) => [b.id, b.name ?? ""]));

  const ids = jobs.map((j) => j.id);
  const attempts = ids.length
    ? await all(
        db.entities.PublishingAttempt,
        { workspace_id: workspaceId, job_id: { $in: ids } },
        { sort: "-created_date", limit: 400 },
      )
    : [];
  const byJob = {};
  for (const attempt of attempts) {
    const list = (byJob[attempt.job_id] ??= []);
    if (list.length < 3) list.push(attempt);
  }

  const projected = jobs.map((job) =>
    publicJob(job, {
      content_title: titleById[job.content_id] ?? "",
      content_platform: platformById[job.content_id] ?? "",
      content_brand_id: brandById[job.content_id] ?? "",
      content_brand_name: brandName[brandById[job.content_id]] ?? "",
      connection_name: nameById[job.connection_id] ?? "",
      attempts: byJob[job.id] ?? [],
    }),
  );

  // Platform and brand live on the content record, so they are filtered after the join.
  return projected.filter(
    (job) =>
      (!opts.platform || job.content_platform === opts.platform) &&
      (!opts.brand_id || job.content_brand_id === opts.brand_id),
  );
}

export async function getJob(db, userId, workspaceId, jobId) {
  const job = await loadJob(db, userId, workspaceId, jobId);
  const [content, connection, attempts] = await Promise.all([
    db.entities.ContentItem.get(job.content_id).catch(() => null),
    db.entities.SocialConnection.get(job.connection_id).catch(() => null),
    all(db.entities.PublishingAttempt, { workspace_id: workspaceId, job_id: job.id }, { sort: "-created_date", limit: 20 }),
  ]);
  return {
    job: publicJob(job),
    content: content
      ? { id: content.id, title: content.title ?? "", platform: content.platform ?? "", status: content.status }
      : null,
    connection: connection
      ? { id: connection.id, display_name: connection.display_name ?? "", status: connection.status }
      : null,
    attempts,
  };
}

export async function previewValidation(db, userId, workspaceId, { contentId, connectionId }) {
  await membershipFor(db, userId, workspaceId);
  const content = await db.entities.ContentItem.get(contentId);
  if (content.workspace_id !== workspaceId) throw new Error("Content not found in this workspace.");
  const connection = await db.entities.SocialConnection.get(connectionId);
  if (connection.workspace_id !== workspaceId) throw new Error("Account not found in this workspace.");
  return validateForConnection({ connection, content });
}
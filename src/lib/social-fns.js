import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { svc } from "@/lib/workspace.server";
import {
  connectSimulation,
  disconnectConnection,
  listConnections,
  reconnectConnection,
  requestAuthorization,
  validateConnection,
} from "@/lib/social/connections.server";
import {
  getJob,
  listJobs,
  previewValidation,
  scheduleJob,
} from "@/lib/social/publishing.server";
import { cancelJob, reconcileJob, rescheduleJob, retryJob, runDueJobs, runJob } from "@/lib/social/publishing-runner.server";
import { getOperations } from "@/lib/social/operations.server";

/**
 * Server functions for social connections and publishing.
 *
 * Every handler is authenticated and every domain call re-checks workspace
 * membership, so a foreign workspace or connection id is refused rather than
 * trusted. No function returns a token, secret or credential reference.
 */

const Workspace = z.object({ workspace_id: z.string().min(1) });
const Id = z.object({ workspace_id: z.string().min(1), id: z.string().min(1) });

/* ------------------------------------------------------------ connections */

export const listSocialConnections = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(Workspace)
  .handler(({ data, context }) => listConnections(svc(context), context.user.id, data.workspace_id));

export const connectSimulationAccount = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      workspace_id: z.string().min(1),
      simulated_platform: z.enum(["facebook", "instagram", "linkedin", "tiktok", "youtube", "pinterest", "threads", "x"]),
      display_name: z.string().max(80).optional(),
      scenario: z.enum(["connected", "expired"]).optional(),
    }),
  )
  .handler(({ data, context }) => connectSimulation(svc(context), context.user, data.workspace_id, data));

export const validateSocialConnection = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(Id)
  .handler(({ data, context }) => validateConnection(svc(context), context.user, data.workspace_id, data.id));

export const reconnectSocialConnection = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(Id)
  .handler(({ data, context }) => reconnectConnection(svc(context), context.user, data.workspace_id, data.id));

export const disconnectSocialConnection = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(Id)
  .handler(({ data, context }) => disconnectConnection(svc(context), context.user, data.workspace_id, data.id));

/** Reports what a real provider would need. It never starts an OAuth flow. */
export const requestProviderAuthorization = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      workspace_id: z.string().min(1),
      provider: z.enum(["facebook", "instagram", "linkedin", "tiktok", "youtube", "pinterest", "threads", "x"]),
    }),
  )
  .handler(({ data, context }) => requestAuthorization(svc(context), context.user, data.workspace_id, data.provider));

/* -------------------------------------------------------------- publishing */

export const previewPublishValidation = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      workspace_id: z.string().min(1),
      content_id: z.string().min(1),
      connection_id: z.string().min(1),
    }),
  )
  .handler(({ data, context }) =>
    previewValidation(svc(context), context.user.id, data.workspace_id, {
      contentId: data.content_id,
      connectionId: data.connection_id,
    }),
  );

export const schedulePublish = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      workspace_id: z.string().min(1),
      content_id: z.string().min(1),
      connection_id: z.string().min(1),
      scheduled_for: z.string().min(1).max(40),
      simulation_scenario: z.enum(["success", "retryable_error", "permanent_error", "uncertain_delivery"]).optional(),
      // 0 = publish whenever available; otherwise the delay limit in hours (24 by default).
      max_delay_hours: z.number().int().min(0).max(720).optional(),
      publish_deadline: z.string().max(40).optional(),
    }),
  )
  .handler(({ data, context }) => scheduleJob(svc(context), context.user, data.workspace_id, data));

/** Explicit authorisation to publish a job that was held for review or ran out of time. */
export const reschedulePublishingJob = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      workspace_id: z.string().min(1),
      job_id: z.string().min(1),
      scheduled_for: z.string().min(1).max(40),
      max_delay_hours: z.number().int().min(0).max(720).optional(),
      publish_deadline: z.string().max(40).optional(),
    }),
  )
  .handler(({ data, context }) =>
    rescheduleJob(svc(context), context.user, data.workspace_id, {
      jobId: data.job_id,
      scheduled_for: data.scheduled_for,
      max_delay_hours: data.max_delay_hours,
      publish_deadline: data.publish_deadline,
    }),
  );

export const listPublishingJobs = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      workspace_id: z.string().min(1),
      status: z
        .enum([
          "queued",
          "publishing",
          "published",
          "failed",
          "retry_required",
          "connection_expired",
          "uncertain_delivery",
          "cancelled",
        ])
        .optional(),
      statuses: z.array(z.string().max(30)).max(8).optional(),
      platform: z.string().max(30).optional(),
      brand_id: z.string().max(60).optional(),
      from: z.string().max(40).optional(),
      to: z.string().max(40).optional(),
      limit: z.number().int().min(1).max(200).optional(),
    }),
  )
  .handler(({ data, context }) =>
    listJobs(svc(context), context.user.id, data.workspace_id, {
      status: data.status,
      statuses: data.statuses,
      platform: data.platform,
      brand_id: data.brand_id,
      from: data.from,
      to: data.to,
      limit: data.limit,
    }),
  );

/** Counters, account health and scheduler state for the operations view. */
export const getPublishingOperations = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1) }))
  .handler(({ data, context }) => getOperations(svc(context), context.user.id, data.workspace_id));

export const getPublishingJob = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), job_id: z.string().min(1) }))
  .handler(({ data, context }) => getJob(svc(context), context.user.id, data.workspace_id, data.job_id));

export const runPublishingJob = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), job_id: z.string().min(1) }))
  .handler(({ data, context }) => runJob(svc(context), context.user, data.workspace_id, data.job_id));

/**
 * Scheduled drain: settles interrupted runs, then executes every due job. Safe to
 * trigger from several places at once — a job is claimed before it is delivered.
 */
export const runDuePublishingJobs = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), limit: z.number().int().min(1).max(20).optional() }))
  .handler(({ data, context }) =>
    runDueJobs(svc(context), context.user, data.workspace_id, { limit: data.limit ?? 5 }),
  );

export const retryPublishingJob = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), job_id: z.string().min(1) }))
  .handler(({ data, context }) => retryJob(svc(context), context.user, data.workspace_id, data.job_id));

export const cancelPublishingJob = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), job_id: z.string().min(1) }))
  .handler(({ data, context }) => cancelJob(svc(context), context.user, data.workspace_id, data.job_id));

export const reconcilePublishingJob = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      workspace_id: z.string().min(1),
      job_id: z.string().min(1),
      outcome: z.enum(["published", "not_published"]),
      external_post_id: z.string().max(120).optional(),
    }),
  )
  .handler(({ data, context }) =>
    reconcileJob(svc(context), context.user, data.workspace_id, {
      jobId: data.job_id,
      outcome: data.outcome,
      externalPostId: data.external_post_id,
    }),
  );
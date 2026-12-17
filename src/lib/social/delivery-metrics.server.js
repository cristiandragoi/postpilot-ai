import { all } from "@/lib/workspace.server";

/**
 * Delivery reporting that never confuses a simulation with a publication.
 *
 * The classification is derived from evidence on the job itself, never from the content
 * status: a piece of content becomes `published` whether the run was simulated or real,
 * so the status alone cannot answer "did this actually go out?".
 *
 * Evidence rules
 *  - real      mode `live`, status `published`, a provider-issued external id, and no
 *              simulation marker in the provider response
 *  - simulated status `published` on a simulation account, or a `sim_` reference, or a
 *              response that says it was simulated
 *  - uncertain the job is waiting for a human reconciliation decision
 *  - failed    the job ended without delivery
 *  - scheduled queued or in flight
 *  - legacy    marked published with no external id at all: not enough evidence to call it
 *              a real delivery, so it is reported separately and never counted as one
 *
 * `partial` is per content item: it reached at least one channel for real and did not
 * reach another.
 */

export const DELIVERY_BUCKETS = [
  "real",
  "simulated",
  "partial",
  "failed",
  "uncertain",
  "scheduled",
  "cancelled",
  "unverified_legacy",
];

const isSimulationReference = (value) => /^sim[_:]/i.test(String(value ?? ""));

export function classifyJob(job) {
  const status = String(job?.status ?? "");

  if (status === "published") {
    const external = String(job?.external_post_id ?? "");
    const response = String(job?.provider_response ?? "");
    const simulated =
      job?.mode === "simulation" || isSimulationReference(external) || response.includes('"simulated":true');
    if (simulated) return "simulated";
    if (!external) return "unverified_legacy";
    return "real";
  }
  if (status === "uncertain_delivery") return "uncertain";
  if (status === "failed" || status === "connection_expired" || status === "retry_required") return "failed";
  if (status === "cancelled") return "cancelled";
  return "scheduled";
}

/** Whether a job is evidence of a real external publication. */
export const isRealDelivery = (job) => classifyJob(job) === "real";

export async function deliverySummary(db, workspaceId, { limit = 1000 } = {}) {
  const [jobs, publishedContent] = await Promise.all([
    all(db.entities.PublishingJob, { workspace_id: workspaceId }, { limit }),
    all(db.entities.ContentItem, { workspace_id: workspaceId, status: "published" }, { limit }),
  ]);

  const counts = Object.fromEntries(DELIVERY_BUCKETS.map((bucket) => [bucket, 0]));
  const byContent = new Map();

  for (const job of jobs) {
    const bucket = classifyJob(job);
    counts[bucket] += 1;
    const key = job.content_id ?? "";
    const entry =
      byContent.get(key) ?? { real: 0, simulated: 0, failed: 0, uncertain: 0, scheduled: 0, cancelled: 0, legacy: 0 };
    entry[bucket === "unverified_legacy" ? "legacy" : bucket] += 1;
    byContent.set(key, entry);
  }

  let partial = 0;
  for (const entry of byContent.values()) {
    if (entry.real > 0 && (entry.failed > 0 || entry.uncertain > 0)) partial += 1;
  }

  // A content item marked published with no job behind it has no delivery evidence at
  // all. It is counted as unverified rather than being promoted to a real publication.
  const contentWithJobs = new Set(jobs.map((job) => job.content_id));
  const unverified = counts.unverified_legacy + publishedContent.filter((item) => !contentWithJobs.has(item.id)).length;

  return {
    real: counts.real,
    simulated: counts.simulated,
    partial,
    failed: counts.failed,
    uncertain: counts.uncertain,
    scheduled: counts.scheduled,
    cancelled: counts.cancelled,
    unverified_legacy: unverified,
    content_delivered: [...byContent.values()].filter((entry) => entry.real > 0).length,
    content_simulated: [...byContent.values()].filter((entry) => entry.real === 0 && entry.simulated > 0).length,
    total_jobs: jobs.length,
  };
}
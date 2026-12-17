/**
 * Publishing lifecycle vocabulary, shared by server code and UI.
 *
 * Content statuses keep their existing meaning (see content-meta). The publishing
 * job carries the finer-grained delivery state: queued → publishing → published,
 * with retry_required, connection_expired, uncertain_delivery and cancelled as
 * the branches that need a human decision.
 */

export const JOB_STATUSES = [
  { id: "queued", label: "Queued", tone: "purple", description: "Waiting to be executed." },
  { id: "publishing", label: "Publishing", tone: "blue", description: "A worker holds the job and is delivering it." },
  { id: "published", label: "Published", tone: "green", description: "The provider confirmed the publication." },
  { id: "failed", label: "Failed", tone: "red", description: "The provider rejected the post permanently." },
  { id: "retry_required", label: "Retry required", tone: "yellow", description: "A temporary failure. Safe to retry." },
  { id: "connection_expired", label: "Connection expired", tone: "red", description: "The account needs to be reconnected." },
  { id: "uncertain_delivery", label: "Uncertain delivery", tone: "yellow", description: "Delivery was not confirmed. Reconcile before retrying." },
  { id: "expired", label: "Window passed", tone: "yellow", description: "The publishing window passed. Nothing was sent; reschedule it explicitly to publish." },
  { id: "review_required", label: "Review required", tone: "yellow", description: "Approval or destination evidence is missing. Nothing was sent; review and reschedule." },
  { id: "cancelled", label: "Cancelled", tone: "gray", description: "Cancelled before delivery." },
];

export const ERROR_CLASSES = [
  { id: "none", label: "No error" },
  { id: "auth", label: "Authorization" },
  { id: "rate_limit", label: "Rate limit" },
  { id: "validation", label: "Content rejected" },
  { id: "network", label: "Network" },
  { id: "provider_permanent", label: "Provider permanent error" },
  { id: "uncertain", label: "Uncertain outcome" },
  { id: "unknown", label: "Unknown" },
];

export const CONNECTION_STATUSES = [
  { id: "connected", label: "Connected", tone: "green" },
  { id: "expired", label: "Authorization expired", tone: "red" },
  { id: "needs_attention", label: "Needs attention", tone: "yellow" },
  { id: "error", label: "Error", tone: "red" },
  { id: "disconnected", label: "Disconnected", tone: "gray" },
];

/** Scenarios a simulation connection can be created with. */
export const CONNECTION_SCENARIOS = [
  { id: "connected", label: "Healthy connection", description: "Authorization is valid and publishing can proceed." },
  { id: "expired", label: "Expired authorization", description: "Every publish attempt fails with an authorization error until reconnected." },
];

/** Scenarios a simulated publish can be queued with. */
export const PUBLISH_SCENARIOS = [
  { id: "success", label: "Successful publish", description: "The provider confirms delivery on the first attempt." },
  { id: "retryable_error", label: "Temporary failure, then success", description: "The first attempt fails with a retryable error; the retry succeeds." },
  { id: "permanent_error", label: "Permanent failure", description: "The provider rejects the post and retrying cannot help." },
  { id: "uncertain_delivery", label: "Uncertain delivery", description: "Delivery is not confirmed. Retrying is refused until the outcome is reconciled." },
];

export const jobStatusMeta = (id) => JOB_STATUSES.find((s) => s.id === id) ?? { label: id ?? "—", tone: "gray", description: "" };
export const connectionStatusMeta = (id) =>
  CONNECTION_STATUSES.find((s) => s.id === id) ?? { label: id ?? "—", tone: "gray" };
export const errorClassLabel = (id) => ERROR_CLASSES.find((e) => e.id === id)?.label ?? id ?? "—";

/** Job statuses a worker may execute. */
export const RUNNABLE_STATUSES = ["queued", "retry_required"];

/** A job in one of these states needs a human decision before it can run again. */
export const ATTENTION_STATUSES = ["failed", "connection_expired", "uncertain_delivery"];

export const isTerminal = (job) => ["published", "cancelled"].includes(job?.status);

/** Retrying is allowed for a temporary failure or after reconciliation — never for an uncertain outcome. */
export function canRetryJob(job) {
  if (!job) return false;
  if (job.status === "uncertain_delivery") return false;
  // An expired window or missing approval is not a transient failure: retrying would either
  // publish late or publish without approval, so only a reschedule may move these.
  if (needsReschedule(job)) return false;
  const attempts = Number(job.attempt_count) || 0;
  const max = Number(job.max_attempts) || 3;
  if (attempts >= max) return false;
  return job.status === "retry_required" || job.status === "failed" || job.status === "connection_expired";
}

/** A job whose window passed, or that lacks approval evidence, needs an explicit reschedule. */
export const RESCHEDULABLE_STATUSES = ["expired", "review_required", "failed", "retry_required", "connection_expired"];

export const canRescheduleJob = (job) => !!job && RESCHEDULABLE_STATUSES.includes(job.status);

export const needsReschedule = (job) => ["expired", "review_required"].includes(job?.status);

export const canRunJob = (job) =>
  !!job && RUNNABLE_STATUSES.includes(job.status) && (Number(job.attempt_count) || 0) < (Number(job.max_attempts) || 3);

/** True while a worker holds an unexpired lease on the job. */
export const hasLiveLease = (job, now = Date.now()) =>
  !!job && job.status === "publishing" && !!job.lease_expires_at && new Date(job.lease_expires_at).getTime() > now;

/** A running job can only be cancelled once its lease expired, so a live worker is never overruled. */
export const canCancelJob = (job, now = Date.now()) =>
  !!job &&
  (["queued", "retry_required", "failed", "connection_expired"].includes(job.status) ||
    (job.status === "publishing" && !hasLiveLease(job, now)));

export const needsReconciliation = (job) => job?.status === "uncertain_delivery";
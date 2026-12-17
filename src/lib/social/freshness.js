/**
 * Publishing freshness.
 *
 * Two independent questions are answered here, both purely and with an injectable clock:
 *
 *  1. Snapshot freshness — is the post still the one that was queued and approved?
 *     A queued post is a promise about one specific version of one specific account, so the
 *     runner compares what it is about to send against the snapshot taken at queue time.
 *     The snapshot covers only what a provider would actually post; scheduling metadata
 *     (`scheduled_for`, status, version counter) is deliberately excluded, so queueing a
 *     post does not make its own job look stale.
 *
 *  2. Time freshness — is it still acceptable to publish at all? A job carries a delay
 *     policy: publish whenever available, publish within a maximum delay, and optionally
 *     an absolute deadline. Past that window the job is expired and must be rescheduled
 *     explicitly; it is never dispatched late on its own.
 */

export const PUBLISHED_FIELDS = [
  "platform",
  "format",
  "title",
  "hook",
  "body",
  "caption",
  "hashtags",
  "call_to_action",
  "media_ids",
];

/** FNV-1a over the canonical JSON. Small, synchronous and dependency-free. */
function digest(value) {
  const input = String(value ?? "");
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/** Stable digest of everything that would be posted. */
export function contentSnapshot(content) {
  const row = {};
  for (const key of PUBLISHED_FIELDS) {
    const value = content?.[key];
    row[key] = Array.isArray(value) ? value.map(String) : value == null ? "" : String(value);
  }
  return digest(JSON.stringify(row));
}

/** Which account a job was queued for. The external account id survives a reconnect. */
export const connectionIdentity = (connection) =>
  String(connection?.external_account_id || connection?.id || "");

export const FRESHNESS_STATES = [
  { id: "fresh", label: "Matches the queued post" },
  { id: "refreshed", label: "Re-approved on retry" },
  { id: "content_changed", label: "Post edited after queueing" },
  { id: "account_changed", label: "Account changed after queueing" },
  { id: "expired", label: "Publishing window passed" },
  { id: "unchecked", label: "Queued before freshness checks" },
];

export const freshnessLabel = (id) => FRESHNESS_STATES.find((s) => s.id === id)?.label ?? "Unchecked";

/* ------------------------------------------------------- delay policy */

export const DEFAULT_MAX_DELAY_HOURS = 24;
export const MAX_DELAY_LIMIT_HOURS = 720;

export const DELAY_POLICIES = [
  {
    id: "max_delay",
    label: "Within a maximum delay",
    description: "Publish late if needed, but never later than the delay allows. After that the job waits for review.",
  },
  {
    id: "whenever",
    label: "Whenever available",
    description: "Publish at the next opportunity, however late that is. No delay limit.",
  },
];

export const delayPolicyLabel = (id) =>
  DELAY_POLICIES.find((p) => p.id === id)?.label ?? "Unspecified";

const toDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/**
 * The window a job may still be published in.
 *
 * `until` is null when nothing bounds the job. An absolute deadline always bounds it, even
 * under a "whenever available" policy; a delay limit bounds it from the scheduled time.
 */
export function freshnessWindow(job) {
  const base = toDate(job?.scheduled_for);
  const hours = Number(job?.max_delay_hours);
  const deadline = toDate(job?.publish_deadline);
  const policy = job?.freshness_policy || (Number.isFinite(hours) && hours > 0 ? "max_delay" : "");

  let until = null;
  if (policy === "max_delay" && base && Number.isFinite(hours) && hours > 0) {
    until = new Date(base.getTime() + hours * 3_600_000);
  }
  if (deadline) until = until ? new Date(Math.min(until.getTime(), deadline.getTime())) : deadline;

  return {
    policy: policy || "unbounded",
    maxDelayHours: Number.isFinite(hours) ? hours : null,
    base,
    deadline,
    until,
  };
}

/**
 * Time freshness at a given instant. Pure: the caller supplies the clock, so the policy can
 * be tested deterministically and the scheduler's own time is never assumed.
 */
export function timeFreshness(job, now = new Date()) {
  const window = freshnessWindow(job);
  const at = now instanceof Date ? now : new Date(now);

  if (!window.until) {
    return {
      ok: true,
      // An explicit "whenever available" policy is a decision, not missing evidence.
      code: window.policy === "whenever" ? "within_window" : "unchecked_policy",
      until: "",
      lateMinutes: 0,
      message: "",
    };
  }

  if (at.getTime() > window.until.getTime()) {
    return {
      ok: false,
      code: "expired",
      until: window.until.toISOString(),
      lateMinutes: Math.round((at.getTime() - window.until.getTime()) / 60_000),
      message:
        "This job is past the publishing window set for it, so nothing was sent. Reschedule it if it should still go out, or review the content and queue it again.",
    };
  }

  return { ok: true, code: "within_window", until: window.until.toISOString(), lateMinutes: 0, message: "" };
}

/**
 * Snapshot comparison, no I/O: the caller supplies the job, the content as it stands now and
 * the connection as it stands now.
 */
export function freshnessCheck({ job, content, connection }) {
  if (!content) {
    return { ok: false, code: "content_changed", message: "The post for this job no longer exists, so nothing was sent." };
  }
  if (!connection) {
    return { ok: false, code: "account_changed", message: "The account for this job no longer exists, so nothing was sent." };
  }

  const expected = String(job?.content_fingerprint ?? "");
  if (expected && expected !== contentSnapshot(content)) {
    return {
      ok: false,
      code: "content_changed",
      message:
        "The post was edited after this job was queued, so nothing was sent. Review the current version and queue it again.",
    };
  }

  const account = String(job?.connection_account_id ?? "");
  if (account && account !== connectionIdentity(connection)) {
    return {
      ok: false,
      code: "account_changed",
      message:
        "The account behind this job changed after it was queued, so nothing was sent. Queue the post again for the account you want.",
    };
  }

  // A job queued before snapshots existed has nothing to compare against; it runs, and the
  // state says so rather than claiming it was verified.
  return { ok: true, code: expected ? "fresh" : "unchecked", message: "" };
}
/**
 * Approval binding.
 *
 * An approval is a statement about one exact version of a post, so it is stored as the
 * digest of everything that would be published. Editing the caption, the text, the hashtags
 * or the media changes that digest and the previous approval no longer applies — it is not
 * silently carried over, and a retry never re-approves anything.
 *
 * Pure: no I/O, so the rules can be tested with fixed inputs.
 */

import { contentSnapshot } from "./freshness";

export const APPROVAL_CODES = [
  { id: "approved", label: "Approved for this version" },
  { id: "missing", label: "No approval recorded" },
  { id: "stale", label: "Approval does not cover the current version" },
  { id: "missing_approver", label: "Approval has no approver recorded" },
  { id: "job_mismatch", label: "Job was queued for a different approval" },
];

export const approvalLabel = (id) => APPROVAL_CODES.find((c) => c.id === id)?.label ?? "Unapproved";

/** True when the content carries an approval that covers exactly what would be posted now. */
export function contentApproved(content) {
  const approved = String(content?.approved_fingerprint ?? "");
  if (!approved || !content?.approved_by_id) return false;
  return approved === contentSnapshot(content);
}

/**
 * The approval a job may rely on. `job.approval_fingerprint` is the evidence captured when
 * the job was queued; a job that carries none (legacy) cannot claim approval at all.
 */
export function approvalState({ job, content }) {
  const snapshot = contentSnapshot(content);
  const approved = String(content?.approved_fingerprint ?? "");

  if (!approved) {
    return {
      ok: false,
      code: "missing",
      message: "This post has no recorded approval for its current version, so nothing was sent. Approve it, then queue it again.",
    };
  }
  if (!content?.approved_by_id) {
    return {
      ok: false,
      code: "missing_approver",
      message: "The recorded approval does not name who granted it, so it cannot be relied on. Approve the post again.",
    };
  }
  if (approved !== snapshot) {
    return {
      ok: false,
      code: "stale",
      message:
        "The post was edited after it was approved, so the approval no longer covers it and nothing was sent. Review the current version and approve it explicitly.",
    };
  }

  const jobApproval = String(job?.approval_fingerprint ?? "");
  if (jobApproval && jobApproval !== approved) {
    return {
      ok: false,
      code: "job_mismatch",
      message:
        "This job was queued against a different approval than the post carries now, so nothing was sent. Approve the post and queue it again.",
    };
  }

  return { ok: true, code: "approved", message: "" };
}
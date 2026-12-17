import { assertCanWrite } from "@/lib/workspace.server";
import { contentSnapshot } from "@/lib/social/freshness";

/**
 * The approval decision for one content edit, kept in one place so the write path and the
 * acceptance checks run exactly the same rule.
 *
 * - Approving records the digest of what would be published and who approved it. Only a
 *   member whose role may change content can do it.
 * - Editing any published field after an approval clears that approval, and content that was
 *   approved or already scheduled drops back to review. The approval is never carried over
 *   to a version nobody approved.
 */
export function approvalPatch({ item, patch, membership, userId, now = new Date() }) {
  const before = contentSnapshot(item);
  const after = contentSnapshot({ ...item, ...patch });
  const next = { ...patch };
  const approving = patch.status === "approved";

  if (approving) {
    assertCanWrite(membership);
    next.approved_fingerprint = after;
    next.approved_version = Number(item.version) || 1;
    next.approved_by_id = userId;
    next.approved_at = now.toISOString();
    return { patch: next, approving: true, invalidated: false, snapshot: after };
  }

  if (after !== before && item.approved_fingerprint) {
    next.approved_fingerprint = "";
    next.approved_version = 0;
    next.approved_by_id = "";
    next.approved_at = "";
    if (["approved", "scheduled"].includes(item.status)) next.status = "review_required";
    return { patch: next, approving: false, invalidated: true, snapshot: after };
  }

  return { patch: next, approving: false, invalidated: false, snapshot: after };
}
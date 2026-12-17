import { all, clip } from "@/lib/workspace.server";

/**
 * Persistent in-app notifications.
 *
 * Every notification carries a `dedupe_key`: the same event never produces two rows,
 * even when two workers finish the same job at once (the losers are pruned after the
 * insert). Read state is per user (`read_by`), so one member reading an item does not
 * hide it from the rest of the workspace.
 *
 * `email_state` is the seam for a future email channel. Nothing sends email in this
 * phase: it stays `not_queued`.
 */

export const NOTIFICATION_TYPES = [
  { id: "publication_succeeded", label: "Publication successful", tone: "success" },
  { id: "publication_failed", label: "Publication failed", tone: "danger" },
  { id: "reconnection_required", label: "Reconnection required", tone: "warning" },
  { id: "credential_expiring", label: "Credential expiring", tone: "warning" },
  { id: "delivery_uncertain", label: "Delivery uncertain", tone: "warning" },
  { id: "retry_exhausted", label: "Retry exhausted", tone: "danger" },
  { id: "scheduler_unavailable", label: "Scheduler unavailable", tone: "danger" },
];

const TYPE_BY_ID = Object.fromEntries(NOTIFICATION_TYPES.map((t) => [t.id, t]));
export const notificationMeta = (id) => TYPE_BY_ID[id] ?? { id, label: id || "Update", tone: "default" };

/** Where a notification points. Computed from the entity it is about. */
export function deepLinkFor(notification) {
  if (notification?.entity_type === "SocialConnection") return "/social";
  return "/publishing";
}

export async function notify(db, { workspaceId, type, title, body, entityType, entityId, dedupeKey, now = new Date() }) {
  const key = clip(dedupeKey || `${type}:${entityId || ""}`, 200);
  const existing = await all(db.entities.Notification, { workspace_id: workspaceId, dedupe_key: key }, { limit: 1 });
  if (existing.length) return existing[0];

  const created = await db.entities.Notification.create({
    workspace_id: workspaceId,
    type,
    title: clip(title, 160),
    body: clip(body, 400),
    entity_type: entityType ?? "",
    entity_id: entityId ?? "",
    dedupe_key: key,
    read_by: [],
    email_state: "not_queued",
  });

  // Two workers can pass the check above at the same time; keep the oldest row only.
  const duplicates = await all(
    db.entities.Notification,
    { workspace_id: workspaceId, dedupe_key: key },
    { sort: "created_date", limit: 5 },
  );
  for (const row of duplicates.slice(1)) {
    // A concurrent writer may have pruned the same duplicate already.
    await db.entities.Notification.delete(row.id).catch(() => {});
  }

  return created;
}

/** A notification must never break the operation it reports on. */
export async function safeNotify(db, payload) {
  try {
    return await notify(db, payload);
  } catch (error) {
    console.error(`notification.write failed type=${payload?.type} ref=${clip(error?.message, 120)}`);
    return null;
  }
}

export async function listNotifications(db, userId, workspaceId, { limit = 30 } = {}) {
  const rows = await all(db.entities.Notification, { workspace_id: workspaceId }, { sort: "-created_date", limit });
  return rows.map((row) => {
    const readBy = Array.isArray(row.read_by) ? row.read_by : [];
    return {
      id: row.id,
      type: row.type,
      title: row.title,
      body: row.body,
      entity_type: row.entity_type,
      entity_id: row.entity_id,
      created_date: row.created_date,
      read: readBy.includes(userId),
      email_state: row.email_state ?? "not_queued",
      link: deepLinkFor(row),
    };
  });
}

export async function markRead(db, userId, workspaceId, id, now = new Date()) {
  const row = await db.entities.Notification.get(id).catch(() => null);
  if (!row || row.workspace_id !== workspaceId) throw new Error("Notification not found in this workspace.");
  const readBy = Array.isArray(row.read_by) ? row.read_by : [];
  if (readBy.includes(userId)) return { id, read: true };
  await db.entities.Notification.update(id, { read_by: [...readBy, userId].slice(0, 50) });
  return { id, read: true, at: now.toISOString() };
}

export async function markAllRead(db, userId, workspaceId) {
  const rows = await all(db.entities.Notification, { workspace_id: workspaceId }, { sort: "-created_date", limit: 100 });
  const unread = rows.filter((row) => !(Array.isArray(row.read_by) ? row.read_by : []).includes(userId));
  for (const row of unread) {
    await db.entities.Notification.update(row.id, {
      read_by: [...(row.read_by ?? []), userId].slice(0, 50),
    });
  }
  return { marked: unread.length };
}
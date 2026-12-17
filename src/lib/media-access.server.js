import { all } from "@/lib/workspace.server";
import { MEDIA_LIMITS } from "@/lib/media-meta";

/**
 * Server-only media access helpers.
 *
 * Kept out of media-fns.js so the browser bundle never pulls a workspace.server
 * import at module scope: these functions touch the database directly.
 *
 * Storage accounting keeps four distinct numbers, because they answer four different
 * questions and conflating them is what allowed an earlier reconciliation to throw away
 * an upload that was still running:
 *
 *   storage_bytes            persisted consumption (every asset, archived included, plus
 *                            objects whose deletion could not be confirmed)
 *   storage_reserved_bytes   bytes held by uploads in flight
 *   storage_committed_bytes  the sum of the two, and the only number the limit is
 *                            enforced against — incremented atomically
 *   storage_orphan_bytes     objects whose asset record is gone but whose bytes still
 *                            exist in private storage
 *
 * Reconciliation recomputes the persisted number from the assets and derives the
 * committed total from the *reserved* number it read. It never writes a reservation
 * away, and its write is conditional on that reserved number still being current, so a
 * reservation that arrives during a reconciliation is not lost.
 */

export const SIGN_TTL_SECONDS = 300;
export const DELIVERY_TTL_SECONDS = 3600;
export const MAX_SIGN_BATCH = 24;
export const BLOCKING_CONTENT_STATUSES = ["scheduled", "publishing"];
export const RESERVATION_TTL_MS = 30 * 60_000;

const workspaceLimit = () => MEDIA_LIMITS.workspaceBytes;
const sizeOf = (value) => Math.max(0, Math.round(Number(value) || 0));

export async function signOne(db, fileUri, expiresIn) {
  if (!fileUri) return "";
  const { signed_url } = await db.integrations.Core.CreateFileSignedUrl({ file_uri: fileUri, expires_in: expiresIn });
  return signed_url ?? "";
}

/** Persisted consumption: the assets themselves plus bytes that could not be reclaimed. */
export async function persistedUsage(db, workspaceId) {
  const rows = await all(db.entities.MediaAsset, { workspace_id: workspaceId }, { limit: 1000 });
  const workspace = await db.entities.Workspace.get(workspaceId).catch(() => null);
  const orphan = sizeOf(workspace?.storage_orphan_bytes);
  const assets = rows.reduce((sum, row) => sum + sizeOf(row.size_bytes), 0);
  return { rows, assets, orphan, bytes: assets + orphan };
}

/** Kept for callers that only need the asset rows and their stored total. */
export async function workspaceUsage(db, workspaceId) {
  const usage = await persistedUsage(db, workspaceId);
  return { rows: usage.rows, bytes: usage.bytes };
}

/**
 * Releases reservations whose upload never completed. A reservation that outlives its
 * window is closed here and its bytes become available again, so a crashed upload cannot
 * hold quota forever.
 */
export async function sweepReservations(db, workspaceId, now = new Date()) {
  const stale = await all(
    db.entities.StorageReservation,
    { workspace_id: workspaceId, status: "active", expires_at: { $lte: now.toISOString() } },
    { limit: 200 },
  );

  let expired = 0;
  for (const row of stale) {
    const bytes = sizeOf(row.size_bytes);
    const won = await db.entities.StorageReservation.updateMany(
      { id: row.id, status: "active" },
      { $set: { status: "expired", reason: "The upload did not finish before its reservation expired." } },
    );
    if (!won?.updated) continue;
    if (bytes) {
      await db.entities.Workspace.updateMany(
        { id: workspaceId, storage_reserved_bytes: { $gte: bytes } },
        { $inc: { storage_reserved_bytes: -bytes, storage_committed_bytes: -bytes } },
      );
    }
    expired += 1;
  }
  return { expired };
}

/** Initialises the counters once from what is actually stored. */
async function ensureCounters(db, workspaceId, workspace) {
  if (workspace.storage_committed_bytes != null && workspace.storage_bytes != null) return workspace;
  const usage = await persistedUsage(db, workspaceId);
  await db.entities.Workspace.update(workspaceId, {
    storage_bytes: usage.bytes,
    storage_reserved_bytes: 0,
    storage_committed_bytes: usage.bytes,
  });
  return { ...workspace, storage_bytes: usage.bytes, storage_reserved_bytes: 0, storage_committed_bytes: usage.bytes };
}

/**
 * Takes a reservation for one upload.
 *
 * The limit is enforced by the increment itself: the write applies only while the
 * committed total is still at or below `limit - bytes`, so two uploads racing for the
 * last free space cannot both win. The reservation row is created first, so a byte that
 * is counted is always attributable to a specific upload and can be released by id.
 */
export async function reserveStorage(db, workspaceId, bytes, { userId = "", now = new Date() } = {}) {
  const size = sizeOf(bytes);
  if (!size) return { ok: true, reservation: null };

  const workspace = await db.entities.Workspace.get(workspaceId).catch(() => null);
  if (!workspace) throw new Error("Workspace not found.");
  await ensureCounters(db, workspaceId, workspace);
  await sweepReservations(db, workspaceId, now);

  const reservation = await db.entities.StorageReservation.create({
    workspace_id: workspaceId,
    user_id: userId,
    size_bytes: size,
    status: "active",
    expires_at: new Date(now.getTime() + RESERVATION_TTL_MS).toISOString(),
    asset_id: "",
    reason: "",
  });

  const gate = await db.entities.Workspace.updateMany(
    { id: workspaceId, storage_committed_bytes: { $lte: workspaceLimit() - size } },
    { $inc: { storage_reserved_bytes: size, storage_committed_bytes: size } },
  );

  if (!gate?.updated) {
    await db.entities.StorageReservation.updateMany(
      { id: reservation.id, status: "active" },
      { $set: { status: "failed", reason: "Not enough storage left in this workspace." } },
    );
    return { ok: false, code: "storage_full", reservation: null };
  }

  return { ok: true, reservation: { ...reservation, size_bytes: size } };
}

/**
 * Turns a reservation into persisted consumption, exactly once.
 *
 * The active → completed transition is the guard: only the caller that wins it moves the
 * bytes from reserved to persisted, and the committed total is left untouched, so an
 * upload is never charged twice. A reservation that expired while its upload was still
 * running is charged afresh, and only if the workspace still has room for it.
 */
export async function completeReservation(db, workspaceId, reservation, { assetId = "", now = new Date() } = {}) {
  if (!reservation?.id) return { ok: false, code: "reservation_missing" };
  const size = sizeOf(reservation.size_bytes);

  const won = await db.entities.StorageReservation.updateMany(
    { id: reservation.id, status: "active" },
    { $set: { status: "completed", asset_id: assetId, completed_at: now.toISOString(), reason: "" } },
  );

  if (won?.updated) {
    if (size) {
      await db.entities.Workspace.updateMany(
        { id: workspaceId, storage_reserved_bytes: { $gte: size } },
        { $inc: { storage_reserved_bytes: -size, storage_bytes: size } },
      );
    }
    return { ok: true };
  }

  const current = await db.entities.StorageReservation.get(reservation.id).catch(() => null);
  if (current?.status === "completed") return { ok: true, idempotent: true };

  const gate = await db.entities.Workspace.updateMany(
    { id: workspaceId, storage_committed_bytes: { $lte: workspaceLimit() - size } },
    { $inc: { storage_committed_bytes: size, storage_bytes: size } },
  );
  if (!gate?.updated) return { ok: false, code: "storage_full" };

  await db.entities.StorageReservation.updateMany(
    { id: reservation.id },
    {
      $set: {
        status: "completed",
        asset_id: assetId,
        completed_at: now.toISOString(),
        reason: "Completed after its reservation had expired.",
      },
    },
  );
  return { ok: true, late: true };
}

/** Gives reserved bytes back when the upload did not become an asset. */
export async function releaseReservation(db, workspaceId, reservation, reason = "The upload did not complete.") {
  if (!reservation?.id) return { released: false };
  const size = sizeOf(reservation.size_bytes);

  const won = await db.entities.StorageReservation.updateMany(
    { id: reservation.id, status: "active" },
    { $set: { status: "released", reason } },
  );
  if (!won?.updated) return { released: false };

  if (size) {
    await db.entities.Workspace.updateMany(
      { id: workspaceId, storage_reserved_bytes: { $gte: size } },
      { $inc: { storage_reserved_bytes: -size, storage_committed_bytes: -size } },
    );
  }
  return { released: true };
}

/**
 * Recomputes persisted consumption from the assets and re-derives the committed total.
 * Active reservations are read, never written: this is the fix for the earlier behaviour
 * where a library load could discard a reservation that was still in use.
 */
export async function reconcileStorage(db, workspaceId) {
  const usage = await persistedUsage(db, workspaceId);
  const workspace = await db.entities.Workspace.get(workspaceId).catch(() => null);
  if (!workspace) return usage.bytes;

  const reserved = sizeOf(workspace.storage_reserved_bytes);
  const committed = usage.bytes + reserved;
  if (Number(workspace.storage_bytes) === usage.bytes && Number(workspace.storage_committed_bytes) === committed) {
    return usage.bytes;
  }

  // Conditional on the reserved figure that was read: a reservation taken in between
  // makes this write a no-op, and the next pass corrects it — nothing is discarded.
  await db.entities.Workspace.updateMany(
    { id: workspaceId, storage_reserved_bytes: reserved },
    { $set: { storage_bytes: usage.bytes, storage_committed_bytes: committed } },
  );
  return usage.bytes;
}

/** The four storage numbers the UI and the upload path both need. */
export async function storageState(db, workspaceId, now = new Date()) {
  await sweepReservations(db, workspaceId, now);
  const persisted = await reconcileStorage(db, workspaceId);
  const workspace = await db.entities.Workspace.get(workspaceId).catch(() => null);
  const reserved = sizeOf(workspace?.storage_reserved_bytes);
  const limit = workspaceLimit();
  return {
    persisted,
    reserved,
    committed: persisted + reserved,
    available: Math.max(0, limit - persisted - reserved),
    orphan: sizeOf(workspace?.storage_orphan_bytes),
    limit,
    label: MEDIA_LIMITS.workspaceLabel,
  };
}

/**
 * Attempts to delete the stored object behind an asset.
 *
 * The app must not claim space back for an object that still exists, so this reports
 * whether the object is really gone. When the platform exposes no deletion capability the
 * bytes keep counting as orphaned instead of being silently forgotten.
 */
export async function deleteStoredObject(db, fileUri) {
  if (!fileUri) return { removed: false, reason: "no_uri" };
  const core = db.integrations?.Core;
  if (typeof core?.DeleteFile !== "function") {
    return {
      removed: false,
      reason: "no_delete_capability",
      message: "The platform exposes no object deletion, so these bytes stay counted.",
    };
  }
  try {
    await core.DeleteFile({ file_uri: fileUri });
    return { removed: true, reason: "deleted" };
  } catch (error) {
    return { removed: false, reason: "delete_failed", message: String(error?.message ?? "").slice(0, 200) };
  }
}

/** Records bytes that stay in storage because their object could not be removed. */
export async function addOrphanBytes(db, workspaceId, bytes) {
  const size = sizeOf(bytes);
  if (!size) return;
  await db.entities.Workspace.updateMany(
    { id: workspaceId },
    { $inc: { storage_orphan_bytes: size, storage_bytes: size, storage_committed_bytes: size } },
  );
}

/** Which content items reference these assets, and whether any of them block deletion. */
export async function usageMap(db, workspaceId, assetIds) {
  if (!assetIds.length) return {};
  const items = await all(
    db.entities.ContentItem,
    { workspace_id: workspaceId, media_ids: { $in: assetIds } },
    { limit: 300 },
  );
  const map = {};
  for (const item of items) {
    for (const id of item.media_ids ?? []) {
      if (!assetIds.includes(id)) continue;
      (map[id] ??= []).push({
        id: item.id,
        title: item.title ?? "Untitled",
        status: item.status,
        scheduled_for: item.scheduled_for ?? "",
        blocking: BLOCKING_CONTENT_STATUSES.includes(item.status),
      });
    }
  }
  return map;
}

/** Recomputes usage counters after content changes; keeps "recently used" truthful. */
export async function syncMediaUsage(db, workspaceId, assetIds) {
  const ids = Array.from(new Set(assetIds.filter(Boolean)));
  if (!ids.length) return;
  const map = await usageMap(db, workspaceId, ids);
  const now = new Date().toISOString();
  await Promise.all(
    ids.map((id) =>
      db.entities.MediaAsset.update(id, {
        usage_count: (map[id] ?? []).length,
        last_used_at: (map[id] ?? []).length ? now : "",
      }).catch(() => null),
    ),
  );
}

/**
 * Resolves the assets a publishing job needs into time-limited provider URLs.
 * Refuses rather than guessing: a missing, archived or unsignable asset stops the
 * attempt instead of publishing a post without its media.
 */
export async function resolveDeliveryMedia(db, workspaceId, mediaIds) {
  const ids = Array.isArray(mediaIds) ? mediaIds.filter(Boolean) : [];
  if (!ids.length) return { media: [], error: null };

  const rows = await all(db.entities.MediaAsset, { workspace_id: workspaceId, id: { $in: ids } }, { limit: 20 });
  const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
  const missing = ids.filter((id) => !byId[id]);
  if (missing.length) return { media: [], error: "An attached asset is no longer in the media library." };

  const media = [];
  for (const id of ids) {
    const row = byId[id];
    if (row.archived || row.validation_status === "rejected") {
      return { media: [], error: `"${row.display_name}" is archived or failed validation and cannot be published.` };
    }
    const url = await signOne(db, row.storage_uri, DELIVERY_TTL_SECONDS).catch(() => "");
    if (!url) return { media: [], error: `A secure delivery URL could not be created for "${row.display_name}".` };
    media.push({
      id: row.id,
      url,
      mime_type: row.mime_type,
      file_type: row.file_type,
      width: Number(row.width) || 0,
      height: Number(row.height) || 0,
      alt_text: row.alt_text ?? "",
      expires_in: DELIVERY_TTL_SECONDS,
    });
  }
  return { media, error: null };
}
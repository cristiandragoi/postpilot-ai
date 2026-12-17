import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { assertCanWrite, audit, clip, membershipFor } from "@/lib/workspace.server";
import {
  MAX_SIGN_BATCH,
  SIGN_TTL_SECONDS,
  addOrphanBytes,
  completeReservation,
  deleteStoredObject,
  reconcileStorage,
  releaseReservation,
  reserveStorage,
  signOne,
  storageState,
  usageMap,
  workspaceUsage,
} from "@/lib/media-access.server";
import { MEDIA_LIMITS } from "@/lib/media-meta";
import {
  CHECKSUM_PARTIAL,
  checkDeclared,
  duplicateVerdict,
  fingerprintUpload,
  hashStoredObject,
  measureStoredFile,
  mediaLimitSummary,
  safeFilename,
  shapeAsset,
  sniffFormat,
} from "@/lib/media.server";

/**
 * Media library server functions.
 *
 * Every entry point resolves the caller's membership of the workspace first, so an
 * asset id from another tenant can never be read, changed, signed or deleted. Storage
 * URIs stay on the server: the browser receives short-lived signed URLs only.
 */

const svc = (context) => context.getBase44().asServiceRole;

/* ------------------------------------------------------------------- reads */

export const listMedia = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      workspace_id: z.string().min(1),
      folder_id: z.string().max(60).optional(),
      brand_id: z.string().max(60).optional(),
      file_type: z.enum(["image", "video", "other"]).optional(),
      tag: z.string().max(40).optional(),
      favorite: z.boolean().optional(),
      archived: z.boolean().optional(),
      search: z.string().max(120).optional(),
      from: z.string().max(40).optional(),
      to: z.string().max(40).optional(),
      sort: z.enum(["-created_date", "created_date", "display_name", "-size_bytes", "-last_used_at"]).optional(),
      limit: z.number().int().min(1).max(120).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = svc(context);
    await membershipFor(db, context.user.id, data.workspace_id);

    const query = { workspace_id: data.workspace_id, archived: data.archived === true };
    if (data.folder_id) query.folder_id = data.folder_id === "root" ? "" : data.folder_id;
    if (data.brand_id) query.brand_id = data.brand_id;
    if (data.file_type) query.file_type = data.file_type;
    if (data.tag) query.tags = { $in: [data.tag] };
    if (data.favorite === true) query.favorite = true;
    if (data.search) query.display_name = { $regex: data.search };
    if (data.from || data.to) {
      query.created_date = {};
      if (data.from) query.created_date.$gte = data.from;
      if (data.to) query.created_date.$lte = data.to;
    }

    const { all } = await import("@/lib/workspace.server");
    const [rows, folders, storage] = await Promise.all([
      all(db.entities.MediaAsset, query, { sort: data.sort ?? "-created_date", limit: data.limit ?? 60 }),
      all(db.entities.MediaFolder, { workspace_id: data.workspace_id }, { sort: "sort_order", limit: 100 }),
      // Reservation-aware: persisted bytes are recomputed from the assets, expired
      // reservations are released, and reservations still in flight are kept.
      storageState(db, data.workspace_id),
    ]);

    return {
      assets: rows.map((row) => shapeAsset(row)),
      folders,
      storage: {
        used: storage.persisted,
        reserved: storage.reserved,
        available: storage.available,
        orphan: storage.orphan,
        limit: storage.limit,
        label: storage.label,
      },
      limits: mediaLimitSummary(),
    };
  });

export const signMedia = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), ids: z.array(z.string().min(1)).max(MAX_SIGN_BATCH) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    await membershipFor(db, context.user.id, data.workspace_id);
    if (!data.ids.length) return { urls: {} };

    const { all } = await import("@/lib/workspace.server");
    const rows = await all(
      db.entities.MediaAsset,
      { workspace_id: data.workspace_id, id: { $in: data.ids } },
      { limit: MAX_SIGN_BATCH },
    );
    const urls = {};
    await Promise.all(
      rows.map(async (row) => {
        urls[row.id] = await signOne(db, row.storage_uri, SIGN_TTL_SECONDS).catch(() => "");
      }),
    );
    return { urls };
  });

export const getMediaAssets = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), ids: z.array(z.string().min(1)).max(20) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    await membershipFor(db, context.user.id, data.workspace_id);
    if (!data.ids.length) return { assets: [] };
    const { all } = await import("@/lib/workspace.server");
    const rows = await all(
      db.entities.MediaAsset,
      { workspace_id: data.workspace_id, id: { $in: data.ids } },
      { limit: 20 },
    );
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    return { assets: data.ids.filter((id) => byId[id]).map((id) => shapeAsset(byId[id])) };
  });

export const getMediaUsage = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    await membershipFor(db, context.user.id, data.workspace_id);
    const asset = await db.entities.MediaAsset.get(data.id);
    if (asset.workspace_id !== data.workspace_id) throw new Error("Asset not found in this workspace.");
    const map = await usageMap(db, data.workspace_id, [data.id]);
    return { items: map[data.id] ?? [] };
  });

/* ----------------------------------------------------------------- upload */

const registerInput = z.object({
  workspace_id: z.string().min(1),
  storage_uri: z.string().min(1).max(600),
  original_filename: z.string().min(1).max(200),
  mime_type: z.string().min(1).max(100),
  size_bytes: z.number().int().min(1).max(MEDIA_LIMITS.video.maxBytes * 2),
  brand_id: z.string().max(60).optional(),
  folder_id: z.string().max(60).optional(),
  display_name: z.string().max(160).optional(),
  description: z.string().max(600).optional(),
  alt_text: z.string().max(400).optional(),
  tags: z.array(z.string().max(40)).max(12).optional(),
  width: z.number().int().min(0).max(20000).optional(),
  height: z.number().int().min(0).max(20000).optional(),
  duration_seconds: z.number().min(0).max(3600).optional(),
});

export const registerMediaAsset = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(registerInput)
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const membership = await membershipFor(db, context.user.id, data.workspace_id);
    assertCanWrite(membership);

    const filename = safeFilename(data.original_filename);
    const declared = checkDeclared({ mime: data.mime_type, filename });
    if (!declared.ok) throw new Error(declared.reason);

    if (data.brand_id) {
      const brand = await db.entities.Brand.get(data.brand_id).catch(() => null);
      if (!brand || brand.workspace_id !== data.workspace_id) throw new Error("Brand not found in this workspace.");
    }
    if (data.folder_id) {
      const folder = await db.entities.MediaFolder.get(data.folder_id).catch(() => null);
      if (!folder || folder.workspace_id !== data.workspace_id) throw new Error("Folder not found in this workspace.");
    }

    const signedUrl = await signOne(db, data.storage_uri, SIGN_TTL_SECONDS);
    if (!signedUrl) throw new Error("The uploaded file could not be reached in storage. Try uploading it again.");

    // The complete object is hashed while it is streamed, so the digest covers every byte
    // without ever holding the file in memory. Only when the object cannot be streamed
    // does the code fall back to a labelled partial fingerprint.
    let measured;
    try {
      measured = await hashStoredObject({ signedUrl });
    } catch {
      try {
        const partial = await measureStoredFile({ signedUrl });
        measured = {
          head: partial.head,
          size: partial.size,
          digest: await fingerprintUpload(partial.bytes, partial.size),
          kind: CHECKSUM_PARTIAL,
        };
      } catch {
        throw new Error("The uploaded file could not be read back for validation. Try uploading it again.");
      }
    }

    const sniffed = sniffFormat(measured.head);
    if (!sniffed) {
      throw new Error("That file is not a JPEG, PNG, WebP, MP4 or MOV file. Unsupported or unsafe files are refused.");
    }
    if (sniffed !== declared.mime) {
      throw new Error(
        `The file's contents are ${sniffed}, but it was uploaded as ${declared.mime}. Upload the original file instead of renaming it.`,
      );
    }

    const limit = declared.kind === "video" ? MEDIA_LIMITS.video.maxBytes : MEDIA_LIMITS.image.maxBytes;
    if (measured.size > limit) {
      const label = declared.kind === "video" ? MEDIA_LIMITS.video.label : MEDIA_LIMITS.image.label;
      throw new Error(`That file is ${Math.round(measured.size / 1024 / 1024)} MB. The limit for ${declared.kind}s is ${label}.`);
    }

    // Duplicate detection first: a known file reserves nothing. Two complete digests that
    // match are the same file; a partial match is only reported as a possibility, because
    // a prefix cannot prove the rest of the object is identical.
    const usage = await workspaceUsage(db, data.workspace_id);
    const live = usage.rows.filter((row) => !row.archived);
    const existing = live.find(
      (row) => duplicateVerdict({ candidate: row, checksum: measured.digest, kind: measured.kind }).duplicate,
    );
    if (existing) return { asset: shapeAsset(existing), duplicate: true };
    const possible = live.some(
      (row) => duplicateVerdict({ candidate: row, checksum: measured.digest, kind: measured.kind }).possible,
    );

    // Then reserve the bytes atomically, before the asset exists. Two uploads racing for
    // the last free space cannot both win: the conditional increment refuses the second.
    const reservation = await reserveStorage(db, data.workspace_id, measured.size, { userId: context.user.id });
    if (!reservation.ok) {
      throw new Error(
        `This workspace has ${MEDIA_LIMITS.workspaceLabel} of media storage and is full. Archive or delete assets before uploading more.`,
      );
    }

    const width = Number(data.width) || 0;
    const height = Number(data.height) || 0;
    let asset;
    try {
      asset = await db.entities.MediaAsset.create({
      workspace_id: data.workspace_id,
      brand_id: data.brand_id ?? "",
      owner_id: context.user.id,
      display_name: clip(data.display_name || filename, 160),
      original_filename: filename,
      file_type: declared.kind,
      mime_type: declared.mime,
      size_bytes: measured.size,
      storage_uri: data.storage_uri,
      thumbnail_uri: "",
      width,
      height,
      aspect_ratio: width && height ? Number((width / height).toFixed(3)) : 0,
      duration_seconds: Number(data.duration_seconds) || 0,
      description: clip(data.description, 600),
      alt_text: clip(data.alt_text, 400),
      tags: (data.tags ?? []).map((t) => clip(t, 40)).filter(Boolean).slice(0, 12),
      folder_id: data.folder_id ?? "",
      processing_status: "ready",
      validation_status: "verified",
      checksum: measured.digest,
      checksum_kind: measured.kind,
      favorite: false,
      archived: false,
      usage_count: 0,
      last_used_at: "",
        created_by_id: context.user.id,
      });
    } catch (error) {
      // The reservation is given back, so a failed write does not leak quota.
      await releaseReservation(db, data.workspace_id, reservation.reservation, "The asset record could not be written.");
      throw error;
    }

    // The bytes move from reserved to persisted exactly once. If the reservation expired
    // while the upload was running and the workspace filled up meanwhile, the asset is not
    // kept, so the library and the counter never disagree.
    const completed = await completeReservation(db, data.workspace_id, reservation.reservation, { assetId: asset.id });
    if (!completed.ok) {
      await db.entities.MediaAsset.delete(asset.id).catch(() => null);
      await reconcileStorage(db, data.workspace_id);
      throw new Error(
        `This workspace has ${MEDIA_LIMITS.workspaceLabel} of media storage and is full. Archive or delete assets before uploading more.`,
      );
    }

    await audit(db, context.user, data.workspace_id, "media.uploaded", "MediaAsset", asset.id, filename);
    return { asset: shapeAsset(asset), duplicate: false, possible_duplicate: possible };
  });

/* ---------------------------------------------------------------- updates */

const patchInput = z.object({
  display_name: z.string().min(1).max(160).optional(),
  description: z.string().max(600).optional(),
  alt_text: z.string().max(400).optional(),
  tags: z.array(z.string().max(40)).max(12).optional(),
  brand_id: z.string().max(60).optional(),
  folder_id: z.string().max(60).optional(),
  favorite: z.boolean().optional(),
  archived: z.boolean().optional(),
});

async function assertPatchTargets(db, workspaceId, patch) {
  if (patch.brand_id) {
    const brand = await db.entities.Brand.get(patch.brand_id).catch(() => null);
    if (!brand || brand.workspace_id !== workspaceId) throw new Error("Brand not found in this workspace.");
  }
  if (patch.folder_id) {
    const folder = await db.entities.MediaFolder.get(patch.folder_id).catch(() => null);
    if (!folder || folder.workspace_id !== workspaceId) throw new Error("Folder not found in this workspace.");
  }
}

export const updateMediaAsset = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), id: z.string().min(1), patch: patchInput }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const membership = await membershipFor(db, context.user.id, data.workspace_id);
    assertCanWrite(membership);
    const asset = await db.entities.MediaAsset.get(data.id);
    if (asset.workspace_id !== data.workspace_id) throw new Error("Asset not found in this workspace.");

    await assertPatchTargets(db, data.workspace_id, data.patch);

    if (data.patch.archived === true) {
      const map = await usageMap(db, data.workspace_id, [asset.id]);
      const blocking = (map[asset.id] ?? []).filter((u) => u.blocking);
      if (blocking.length) {
        throw new Error(
          `This asset is attached to ${blocking.length} scheduled ${blocking.length === 1 ? "post" : "posts"}. Remove it from those posts before archiving.`,
        );
      }
    }

    const patch = { ...data.patch };
    if (patch.tags) patch.tags = patch.tags.map((t) => clip(t, 40)).filter(Boolean).slice(0, 12);
    const updated = await db.entities.MediaAsset.update(data.id, patch);
    await audit(db, context.user, data.workspace_id, "media.updated", "MediaAsset", data.id, updated.display_name);
    return shapeAsset(updated);
  });

export const bulkUpdateMedia = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({ workspace_id: z.string().min(1), ids: z.array(z.string().min(1)).min(1).max(100), patch: patchInput }),
  )
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const membership = await membershipFor(db, context.user.id, data.workspace_id);
    assertCanWrite(membership);
    await assertPatchTargets(db, data.workspace_id, data.patch);

    const { all } = await import("@/lib/workspace.server");
    const rows = await all(
      db.entities.MediaAsset,
      { workspace_id: data.workspace_id, id: { $in: data.ids } },
      { limit: 100 },
    );

    if (data.patch.archived === true) {
      const map = await usageMap(db, data.workspace_id, rows.map((r) => r.id));
      const blocked = rows.filter((r) => (map[r.id] ?? []).some((u) => u.blocking));
      if (blocked.length) {
        throw new Error(
          `${blocked.length} of the selected assets are attached to scheduled posts. Remove them from those posts first.`,
        );
      }
    }

    const patch = { ...data.patch };
    if (patch.tags) patch.tags = patch.tags.map((t) => clip(t, 40)).filter(Boolean).slice(0, 12);
    await db.entities.MediaAsset.bulkUpdate(rows.map((r) => ({ id: r.id, ...patch })));
    await audit(db, context.user, data.workspace_id, "media.bulk_updated", "MediaAsset", "", `${rows.length} asset(s)`);
    return { updated: rows.length };
  });

export const deleteMediaAsset = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const membership = await membershipFor(db, context.user.id, data.workspace_id);
    assertCanWrite(membership);
    const asset = await db.entities.MediaAsset.get(data.id);
    if (asset.workspace_id !== data.workspace_id) throw new Error("Asset not found in this workspace.");

    const map = await usageMap(db, data.workspace_id, [asset.id]);
    const uses = map[asset.id] ?? [];
    const blocking = uses.filter((u) => u.blocking);
    if (blocking.length) {
      throw new Error(
        `This asset is attached to ${blocking.length} scheduled ${blocking.length === 1 ? "post" : "posts"}. Remove it there before deleting it.`,
      );
    }

    // Non-blocking references are detached so no draft keeps a dangling id.
    const referencing = uses.filter((u) => !u.blocking);
    if (referencing.length) {
      const { all } = await import("@/lib/workspace.server");
      const items = await all(
        db.entities.ContentItem,
        { workspace_id: data.workspace_id, id: { $in: referencing.map((u) => u.id) } },
        { limit: 100 },
      );
      await db.entities.ContentItem.bulkUpdate(
        items.map((item) => ({
          id: item.id,
          media_ids: (item.media_ids ?? []).filter((id) => id !== asset.id),
        })),
      );
    }

    // Space is only given back for an object that is really gone. When the platform cannot
    // delete it, the bytes keep counting as orphaned instead of being forgotten — the
    // object still occupies storage, so the quota must still reflect it.
    const removal = await deleteStoredObject(db, asset.storage_uri);
    await db.entities.MediaAsset.delete(asset.id);
    if (!removal.removed) await addOrphanBytes(db, data.workspace_id, Number(asset.size_bytes) || 0);
    await reconcileStorage(db, data.workspace_id);
    await audit(
      db,
      context.user,
      data.workspace_id,
      "media.deleted",
      "MediaAsset",
      asset.id,
      removal.removed ? asset.display_name : `${asset.display_name} (object retained: ${removal.reason})`,
    );
    return { deleted: true, detached_from: referencing.length, object_removed: removal.removed };
  });

/* ---------------------------------------------------------------- folders */

export const createFolder = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({ workspace_id: z.string().min(1), name: z.string().min(1).max(60), brand_id: z.string().max(60).optional() }),
  )
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const membership = await membershipFor(db, context.user.id, data.workspace_id);
    assertCanWrite(membership);
    const { all } = await import("@/lib/workspace.server");
    const existing = await all(db.entities.MediaFolder, { workspace_id: data.workspace_id }, { limit: 100 });
    if (existing.some((f) => f.name.toLowerCase() === data.name.trim().toLowerCase())) {
      throw new Error("A folder with that name already exists.");
    }
    return db.entities.MediaFolder.create({
      workspace_id: data.workspace_id,
      name: clip(data.name.trim(), 60),
      brand_id: data.brand_id ?? "",
      sort_order: existing.length,
      created_by_id: context.user.id,
    });
  });

export const deleteFolder = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const membership = await membershipFor(db, context.user.id, data.workspace_id);
    assertCanWrite(membership);
    const folder = await db.entities.MediaFolder.get(data.id);
    if (folder.workspace_id !== data.workspace_id) throw new Error("Folder not found in this workspace.");

    const { all } = await import("@/lib/workspace.server");
    const inside = await all(
      db.entities.MediaAsset,
      { workspace_id: data.workspace_id, folder_id: data.id },
      { limit: 200 },
    );
    if (inside.length) {
      await db.entities.MediaAsset.bulkUpdate(inside.map((a) => ({ id: a.id, folder_id: "" })));
    }
    await db.entities.MediaFolder.delete(data.id);
    await audit(db, context.user, data.workspace_id, "media.folder_deleted", "MediaFolder", data.id, folder.name);
    return { deleted: true, moved_out: inside.length };
  });
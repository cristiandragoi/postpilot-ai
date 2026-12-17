import { ACCEPTED_TYPES, MEDIA_LIMITS, extensionOf, fileTypeOf } from "@/lib/media-meta";
import { createSha256 } from "@/lib/sha256";

/**
 * Server-side media validation and projections.
 *
 * The browser declares a MIME type and a size; neither is trusted. The upload is read
 * back from private storage, the leading bytes are matched against the format's real
 * signature, and the size and the checksum both come from the stored bytes themselves.
 *
 * Fingerprints are complete-file SHA-256 digests computed by streaming the object in
 * bounded memory (`hashStoredObject`). A partial digest over a prefix is still produced
 * when the object cannot be streamed; the two are labelled and never mixed:
 *  - `complete`  the digest covers every byte of the object, so an equal digest on equal
 *                size is the same file;
 *  - `partial`   the digest covers a prefix only, so a match is a possible duplicate and
 *                is reported as such instead of being treated as a duplicate.
 *
 * Honest limits:
 *  - there is no antivirus scanning (no such service is used in this phase);
 *  - there is no transcoding, so an upload that is not already provider-compliant is
 *    refused rather than converted;
 *  - thumbnails are not generated, so the original is used as its own preview;
 *  - a matching file signature is not evidence that a file is safe: signature matching
 *    and malware scanning are different things and only the first is done here.
 */

export const MEDIA_SIGNATURE_BYTES = 32;
export const MEDIA_HASH_BYTES = 1024 * 1024;
export const CHECKSUM_COMPLETE = "complete";
export const CHECKSUM_PARTIAL = "partial";

const ascii = (head, offset, length) =>
  Array.from(head.slice(offset, offset + length))
    .map((b) => String.fromCharCode(b))
    .join("");

const startsWith = (head, bytes, offset = 0) => bytes.every((b, i) => head[offset + i] === b);

/** Returns the format the bytes actually are, or null when it is not an accepted one. */
export function sniffFormat(head) {
  if (!head || head.length < 12) return null;
  if (startsWith(head, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(head, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 4) === "WEBP") return "image/webp";
  if (ascii(head, 4, 4) === "ftyp") {
    const brand = ascii(head, 8, 4);
    return brand === "qt  " ? "video/quicktime" : "video/mp4";
  }
  return null;
}

/** Keeps a display name safe: no paths, no control characters, bounded length. */
export function safeFilename(name) {
  const base = String(name ?? "")
    .split(/[\\/]/)
    .pop()
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[^A-Za-z0-9._ -]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
  const cleaned = base.replace(/^\.+/, "").slice(0, 120);
  return cleaned || "upload";
}

/** Validates the declared type against the extension and the accepted list. */
export function checkDeclared({ mime, filename }) {
  const declared = String(mime ?? "").toLowerCase().split(";")[0].trim();
  const accepted = ACCEPTED_TYPES.find((t) => t.mime === declared);
  if (!accepted) {
    return {
      ok: false,
      reason: "Only JPEG, PNG, WebP images and MP4 or MOV videos can be uploaded.",
    };
  }
  const ext = extensionOf(filename);
  if (!accepted.extensions.includes(ext)) {
    return {
      ok: false,
      reason: `A ${accepted.label} must have a ${accepted.extensions.join(" or ")} extension.`,
    };
  }
  return { ok: true, mime: declared, kind: accepted.kind, label: accepted.label };
}

/** Reads the head of the stored file and the authoritative size (fallback path). */
export async function measureStoredFile({ signedUrl, fetchImpl = fetch }) {
  const response = await fetchImpl(signedUrl, {
    headers: { Range: `bytes=0-${MEDIA_HASH_BYTES - 1}` },
  });
  if (!response.ok && response.status !== 206) {
    throw new Error("The uploaded file could not be read back from storage.");
  }
  const range = response.headers.get("content-range") ?? "";
  const total = Number(range.split("/")[1]) || 0;
  const blob = await response.blob();
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const head = bytes.slice(0, MEDIA_SIGNATURE_BYTES);
  return { head, bytes, size: total || blob.size };
}

/**
 * Complete server-derived checksum of a stored object, streamed in bounded memory.
 *
 * Only one chunk is held at a time, so a 100 MB video never becomes a 100 MB buffer.
 * The size is counted from the bytes actually read, not taken from a header, and the
 * read stops if the object turns out to be larger than the biggest accepted upload.
 */
export async function hashStoredObject({ signedUrl, fetchImpl = fetch, maxBytes = MEDIA_LIMITS.video.maxBytes }) {
  const response = await fetchImpl(signedUrl);
  if (!response?.ok) throw new Error("The uploaded file could not be read back from storage.");

  const reader = response.body?.getReader?.();
  if (!reader) throw new Error("The stored object cannot be streamed.");

  const hash = createSha256();
  let head = new Uint8Array(0);
  let size = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = value instanceof Uint8Array ? value : new Uint8Array(value);
      size += chunk.length;
      if (size > maxBytes) {
        await reader.cancel().catch(() => {});
        throw new Error("The stored object is larger than the accepted maximum.");
      }
      if (head.length < MEDIA_SIGNATURE_BYTES) {
        const take = Math.min(MEDIA_SIGNATURE_BYTES - head.length, chunk.length);
        const merged = new Uint8Array(head.length + take);
        merged.set(head, 0);
        merged.set(chunk.subarray(0, take), head.length);
        head = merged;
      }
      hash.update(chunk);
    }
  } finally {
    reader.releaseLock?.();
  }

  return { head, size, digest: hash.digest(), kind: CHECKSUM_COMPLETE };
}

/**
 * Partial fingerprint over a prefix plus the size. Only used when the object cannot be
 * streamed; its result is labelled `partial` so it can never be mistaken for a
 * complete-file checksum.
 */
export async function fingerprintUpload(bytes, size) {
  const body = bytes ?? new Uint8Array(0);
  const payload = new Uint8Array(body.length + 12);
  payload.set(body, 0);
  payload.set(new TextEncoder().encode(`:${size}`), body.length);
  const digest = await crypto.subtle.digest("SHA-256", payload);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Whether a stored asset is the same file as the one being uploaded.
 * A complete match is a duplicate; a partial match is only a possibility.
 */
export function duplicateVerdict({ candidate, checksum, kind }) {
  if (!candidate?.checksum || candidate.checksum !== checksum) return { duplicate: false, possible: false };
  const candidateKind = candidate.checksum_kind ?? CHECKSUM_PARTIAL;
  if (kind === CHECKSUM_COMPLETE && candidateKind === CHECKSUM_COMPLETE) {
    return { duplicate: true, possible: false };
  }
  return { duplicate: false, possible: true };
}

/** Total bytes stored for a workspace, including archived assets. */
export function usageOf(assets) {
  return assets.reduce((sum, a) => sum + (Number(a.size_bytes) || 0), 0);
}

/** What the browser may see. The storage URI never leaves the server. */
export function shapeAsset(row, extra = {}) {
  return {
    id: row.id,
    workspace_id: row.workspace_id,
    brand_id: row.brand_id ?? "",
    owner_id: row.owner_id ?? "",
    display_name: row.display_name ?? "",
    original_filename: row.original_filename ?? "",
    file_type: row.file_type ?? fileTypeOf(row.mime_type),
    mime_type: row.mime_type ?? "",
    size_bytes: Number(row.size_bytes) || 0,
    width: Number(row.width) || 0,
    height: Number(row.height) || 0,
    aspect_ratio: Number(row.aspect_ratio) || 0,
    duration_seconds: Number(row.duration_seconds) || 0,
    description: row.description ?? "",
    alt_text: row.alt_text ?? "",
    tags: Array.isArray(row.tags) ? row.tags : [],
    folder_id: row.folder_id ?? "",
    processing_status: row.processing_status ?? "ready",
    validation_status: row.validation_status ?? "verified",
    favorite: row.favorite === true,
    archived: row.archived === true,
    usage_count: Number(row.usage_count) || 0,
    last_used_at: row.last_used_at ?? "",
    checksum_kind: row.checksum_kind ?? CHECKSUM_PARTIAL,
    created_date: row.created_date,
    updated_date: row.updated_date,
    ...extra,
  };
}

export const mediaLimitSummary = () => ({
  image: MEDIA_LIMITS.image,
  video: MEDIA_LIMITS.video,
  workspace: { bytes: MEDIA_LIMITS.workspaceBytes, label: MEDIA_LIMITS.workspaceLabel },
});
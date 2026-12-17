import { clip } from "@/lib/workspace.server";
import { META_GRAPH_URL } from "../providers";
import { classifyMetaError } from "./facebook.server";

/**
 * Instagram Professional publishing adapter.
 *
 * Documented Meta contract, v26.0, never exercised against a live account:
 *   1. POST /{ig-id}/media with image_url or (media_type=REELS, video_url) + caption
 *      → { id: <creation-id> }
 *   2. GET /{creation-id}?fields=status_code  → FINISHED | IN_PROGRESS | ERROR
 *   3. POST /{ig-id}/media_publish with creation_id → { id: <media-id> }
 *   Carousel: one container per child (is_carousel_item=true), then a CAROUSEL
 *   container with children, then media_publish. A carousel counts as one post.
 *
 * Instagram requires media for every format, so with no media library every real
 * attempt is refused before any request is made.
 */

const MAX_STATUS_POLLS = 3;
const DOCUMENTED_POSTS_PER_DAY = 100;

const refusal = (message, extra = {}) => ({
  outcome: "failed",
  errorClass: "validation",
  retryable: false,
  message,
  externalId: "",
  response: { provider: "instagram", refused_before_send: true, message, ...extra },
});

/** Remaining publishing quota, asked of Meta rather than assumed from the documented 100. */
async function remainingQuota({ igId, token, fetchImpl }) {
  try {
    const response = await fetchImpl(`${META_GRAPH_URL}/${igId}/content_publishing_limit?fields=quota_usage,config`, {
      headers: { authorization: `Bearer ${token}` },
    });
    const payload = await response.json().catch(() => null);
    const entry = payload?.data?.[0];
    const usage = Number(entry?.quota_usage);
    if (Number.isFinite(usage)) return { known: true, usage, limit: DOCUMENTED_POSTS_PER_DAY };
  } catch {
    // A quota probe that fails must not block a publish: Meta still enforces the cap.
  }
  return { known: false, usage: null, limit: DOCUMENTED_POSTS_PER_DAY };
}

export async function publishToInstagram({ connection, content, token, mediaUrls = [], fetchImpl, now = new Date() }) {
  const igId = clip(connection?.external_account_id, 60);
  if (!igId) return refusal("This Instagram connection has no account id. Reconnect the account.");

  const caption = String(content?.caption || content?.body || "").trim();
  if (caption.length > 2_200) return refusal("Instagram accepts captions up to 2,200 characters.");
  if (!Array.isArray(mediaUrls) || !mediaUrls.length) {
    return refusal(
      "Instagram publishes images, carousels, reels and video only, and the media library is not available yet. Nothing was sent to Instagram.",
    );
  }
  if (mediaUrls.length > 10) return refusal("Instagram carousels accept at most 10 items.");
  if (!token) {
    return {
      outcome: "failed",
      errorClass: "auth",
      retryable: false,
      message: "This Instagram account has no usable authorization. Reconnect it.",
      externalId: "",
      response: { provider: "instagram", error: "no_credential" },
    };
  }
  if (typeof fetchImpl !== "function") {
    return {
      outcome: "failed",
      errorClass: "provider_permanent",
      retryable: false,
      message: "REAL_PUBLISHING_DISABLED: the Instagram adapter has no network transport in this environment.",
      externalId: "",
      response: { provider: "instagram", disabled: true },
    };
  }

  const quota = await remainingQuota({ igId, token, fetchImpl });
  if (quota.known && quota.usage >= quota.limit) {
    return {
      outcome: "failed",
      errorClass: "rate_limit",
      retryable: true,
      message: `Instagram allows ${quota.limit} API-published posts per rolling 24 hours and this account has used ${quota.usage}.`,
      externalId: "",
      response: { provider: "instagram", error: "publishing_limit_reached", usage: quota.usage },
    };
  }

  const post = async (path, params) => {
    const response = await fetchImpl(`${META_GRAPH_URL}/${path}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ ...params, access_token: token }).toString(),
    });
    const payload = await response.json().catch(() => null);
    return { ok: response.ok && !payload?.error, payload, status: response.status };
  };

  try {
    const isVideo = (url) => /\.(mp4|mov|m4v)(\?|$)/i.test(url);
    let creationId;

    if (mediaUrls.length === 1) {
      const url = mediaUrls[0];
      const created = await post(`${igId}/media`, {
        caption,
        ...(isVideo(url) ? { media_type: "REELS", video_url: url } : { image_url: url }),
      });
      if (!created.ok) throw Object.assign(new Error(created.payload?.error?.message ?? "container failed"), { meta: created.payload?.error });
      creationId = created.payload?.id;

      // A video container is processed asynchronously; publishing before FINISHED fails.
      if (isVideo(url)) {
        for (let poll = 0; poll < MAX_STATUS_POLLS; poll += 1) {
          const status = await fetchImpl(`${META_GRAPH_URL}/${creationId}?fields=status_code`, {
            headers: { authorization: `Bearer ${token}` },
          }).then((r) => r.json().catch(() => null));
          if (status?.status_code === "FINISHED") break;
          if (status?.status_code === "ERROR") {
            return {
              outcome: "failed",
              errorClass: "validation",
              retryable: false,
              message: "Instagram could not process the video container.",
              externalId: "",
              response: { provider: "instagram", error: "container_failed" },
            };
          }
        }
      }
    } else {
      const children = [];
      for (const url of mediaUrls) {
        const child = await post(`${igId}/media`, { is_carousel_item: "true", image_url: url });
        if (!child.ok) throw Object.assign(new Error(child.payload?.error?.message ?? "child container failed"), { meta: child.payload?.error });
        children.push(child.payload?.id);
      }
      const parent = await post(`${igId}/media`, { media_type: "CAROUSEL", children: children.join(","), caption });
      if (!parent.ok) throw Object.assign(new Error(parent.payload?.error?.message ?? "carousel failed"), { meta: parent.payload?.error });
      creationId = parent.payload?.id;
    }

    const published = await post(`${igId}/media_publish`, { creation_id: creationId });
    if (!published.ok) {
      throw Object.assign(new Error(published.payload?.error?.message ?? "publish failed"), { meta: published.payload?.error });
    }

    const mediaId = String(published.payload?.id ?? "");
    if (!mediaId) {
      return {
        outcome: "uncertain",
        errorClass: "uncertain",
        retryable: false,
        message: "Instagram answered without a media id, so delivery cannot be confirmed.",
        externalId: "",
        response: { provider: "instagram", error: "no_media_id", at: now.toISOString() },
      };
    }

    return {
      outcome: "succeeded",
      errorClass: "none",
      retryable: false,
      message: "Instagram accepted the post.",
      externalId: mediaId,
      response: {
        provider: "instagram",
        media_id: mediaId,
        kind: mediaUrls.length > 1 ? "carousel" : isVideo(mediaUrls[0]) ? "reel" : "image",
        at: now.toISOString(),
      },
    };
  } catch (error) {
    const meta = error?.meta;
    if (!meta) {
      return {
        outcome: "uncertain",
        errorClass: "uncertain",
        retryable: false,
        message: `Instagram did not answer (${clip(error?.message, 120) || "network error"}). The post may already be live.`,
        externalId: "",
        response: { provider: "instagram", error: "no_response", at: now.toISOString() },
      };
    }
    const classified = classifyMetaError(meta);
    return {
      outcome: "failed",
      errorClass: classified.errorClass,
      retryable: classified.retryable,
      message: clip(meta.message, 300),
      externalId: "",
      response: { provider: "instagram", code: meta.code ?? null, subcode: meta.error_subcode ?? null },
    };
  }
}
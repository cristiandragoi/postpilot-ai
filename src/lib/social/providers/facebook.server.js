import { clip } from "@/lib/workspace.server";
import { META_GRAPH_URL } from "../providers";

/**
 * Facebook Pages publishing adapter.
 *
 * Written against Meta's documented Graph API v26.0 contract, never exercised against
 * a live Page (no Meta app exists yet). It performs no network call unless the caller
 * passes a fetch implementation, which is how the mocked tests drive it, and the
 * server-side feature flag in adapters.server.js gates the real path.
 *
 * Documented contract used here:
 *  - text / link post: POST /{page-id}/feed with message and optional link
 *  - single or multiple photos: POST /{page-id}/photos with url and caption
 *  - video: POST /{page-id}/videos
 *  - success payload: { id: "<page-id>_<post-id>" }, post URL https://www.facebook.com/<post-id>
 *  - failure payload: { error: { message, type, code, error_subcode, is_transient } }
 *  - permissions: pages_manage_posts (depends on pages_read_engagement, pages_show_list)
 *    and the CREATE_CONTENT task on the Page
 */

const TIMEOUT_MS = 20_000;
const MEDIA_FORMAT = /image|photo|video|reel|carousel|story/i;

/** Meta error codes → the platform's error classes. Unknown codes are permanent. */
export function classifyMetaError(error) {
  const code = Number(error?.code ?? 0);
  const subcode = Number(error?.error_subcode ?? 0);

  const authCodes = [102, 190, 463, 467];
  const authSubcodes = [458, 459, 460, 463, 464, 467];
  if (authCodes.includes(code) || authSubcodes.includes(subcode)) return { errorClass: "auth", retryable: false };

  // 4 = app rate limit, 17 = user rate limit, 32 = page rate limit, 613 = custom limit.
  if ([4, 17, 32, 613, 80000, 80004].includes(code)) return { errorClass: "rate_limit", retryable: true };
  if ([100, 200, 368, 506].includes(code)) return { errorClass: "validation", retryable: false };
  if (code === 1 || code === 2 || error?.is_transient === true) return { errorClass: "network", retryable: true };
  return { errorClass: "provider_permanent", retryable: false };
}

/**
 * Builds the Graph request for one piece of content.
 * Returns { ok: false } with a classified refusal when the content cannot be sent —
 * the media library does not exist yet, so every media format is refused here rather
 * than sent to Meta as a broken request.
 */
export function facebookRequest({ connection, content }) {
  const pageId = clip(connection?.external_account_id, 60);
  if (!pageId) {
    return { ok: false, message: "This Facebook connection has no Page id. Reconnect the Page." };
  }

  const message = String(content?.caption || content?.body || "").trim();
  const format = String(content?.format ?? "");
  const link = (message.match(/https?:\/\/\S+/) ?? [])[0] ?? "";

  if (MEDIA_FORMAT.test(format)) {
    return {
      ok: false,
      message: `${format} needs an image or video, and the media library is not available yet. Nothing was sent to Facebook.`,
    };
  }
  if (!message) return { ok: false, message: "There is no caption or body text to publish." };
  if (message.length > 63_206) return { ok: false, message: "Facebook accepts captions up to 63,206 characters." };

  return {
    ok: true,
    endpoint: `${META_GRAPH_URL}/${pageId}/feed`,
    params: { message, ...(link ? { link } : {}) },
    kind: link ? "link" : "text",
  };
}

const refusal = (message) => ({
  outcome: "failed",
  errorClass: "validation",
  retryable: false,
  message,
  externalId: "",
  response: { provider: "facebook", refused_before_send: true, message },
});

export async function publishToFacebook({ connection, job, content, token, fetchImpl, now = new Date() }) {
  const request = facebookRequest({ connection, content });
  if (!request.ok) return refusal(request.message);
  if (!token) {
    return {
      outcome: "failed",
      errorClass: "auth",
      retryable: false,
      message: "This Page has no usable authorization. Reconnect it.",
      externalId: "",
      response: { provider: "facebook", error: "no_credential" },
    };
  }
  if (typeof fetchImpl !== "function") {
    return {
      outcome: "failed",
      errorClass: "provider_permanent",
      retryable: false,
      message: "REAL_PUBLISHING_DISABLED: the Facebook adapter has no network transport in this environment.",
      externalId: "",
      response: { provider: "facebook", disabled: true },
    };
  }

  const body = new URLSearchParams({ ...request.params, access_token: token });
  let response;
  try {
    response = await fetchImpl(request.endpoint, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    // The request may have reached Meta. Never report this as a clean failure: it is
    // an uncertain delivery and a human has to reconcile it before any retry.
    return {
      outcome: "uncertain",
      errorClass: "uncertain",
      retryable: false,
      message: `Facebook did not answer (${clip(error?.message, 120) || "network error"}). The post may already be live.`,
      externalId: "",
      response: { provider: "facebook", error: "no_response", at: now.toISOString() },
    };
  }

  const payload = await response.json().catch(() => null);

  if (!response.ok || payload?.error) {
    const meta = payload?.error ?? { message: `HTTP ${response.status}` };
    const classified = classifyMetaError(meta);
    return {
      outcome: "failed",
      errorClass: classified.errorClass,
      retryable: classified.retryable,
      message: clip(meta.message, 300) || `Facebook rejected the post (HTTP ${response.status}).`,
      externalId: "",
      response: {
        provider: "facebook",
        status: response.status,
        code: meta.code ?? null,
        subcode: meta.error_subcode ?? null,
        fbtrace_id: meta.fbtrace_id ?? "",
      },
    };
  }

  const postId = String(payload?.id ?? "");
  if (!postId) {
    return {
      outcome: "uncertain",
      errorClass: "uncertain",
      retryable: false,
      message: "Facebook answered without a post id, so delivery cannot be confirmed.",
      externalId: "",
      response: { provider: "facebook", error: "no_post_id", at: now.toISOString() },
    };
  }

  return {
    outcome: "succeeded",
    errorClass: "none",
    retryable: false,
    message: "Facebook accepted the post.",
    externalId: postId,
    publishedUrl: `https://www.facebook.com/${postId.split("_").pop()}`,
    response: { provider: "facebook", post_id: postId, kind: request.kind, at: now.toISOString() },
  };
}
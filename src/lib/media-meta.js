/**
 * Client-safe media vocabulary: accepted formats, hard limits and provider rules.
 *
 * The same rules are used by the browser (previews, disabled buttons) and by the
 * server (upload validation, scheduling). A provider requirement therefore lives in
 * exactly one place instead of drifting between UI and backend.
 */

export const MEDIA_LIMITS = {
  image: { maxBytes: 8 * 1024 * 1024, label: "8 MB" },
  video: { maxBytes: 100 * 1024 * 1024, label: "100 MB" },
  workspaceBytes: 512 * 1024 * 1024,
  workspaceLabel: "512 MB",
};

/** Extension and MIME pairs the uploader accepts. Anything else is refused. */
export const ACCEPTED_TYPES = [
  { mime: "image/jpeg", extensions: ["jpg", "jpeg"], kind: "image", label: "JPEG image" },
  { mime: "image/png", extensions: ["png"], kind: "image", label: "PNG image" },
  { mime: "image/webp", extensions: ["webp"], kind: "image", label: "WebP image" },
  { mime: "video/mp4", extensions: ["mp4"], kind: "video", label: "MP4 video" },
  { mime: "video/quicktime", extensions: ["mov"], kind: "video", label: "MOV video" },
];

export const ACCEPT_ATTRIBUTE = ACCEPTED_TYPES.map((t) => t.mime).join(",");

export const fileTypeOf = (mime) => {
  const found = ACCEPTED_TYPES.find((t) => t.mime === String(mime).toLowerCase());
  return found?.kind ?? "other";
};

export const formatBytes = (bytes) => {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
};

export const extensionOf = (name) => {
  const parts = String(name || "").toLowerCase().split(".");
  return parts.length > 1 ? parts.pop() : "";
};

/**
 * Provider media rules, current as of the Graph API v26.0 documentation.
 * `images: [min, max]`, `video: true` when a video is publishable in that format.
 */
export const PROVIDER_MEDIA_RULES = {
  facebook: {
    label: "Facebook",
    images: [0, 10],
    imageMimes: ["image/jpeg", "image/png", "image/webp"],
    video: true,
    videoMimes: ["video/mp4", "video/quicktime"],
    mediaOptional: true,
  },
  instagram: {
    label: "Instagram",
    images: [1, 10],
    imageMimes: ["image/jpeg", "image/png"],
    video: true,
    videoMimes: ["video/mp4", "video/quicktime"],
    mediaOptional: false,
  },
  simulation: {
    label: "Simulated account",
    images: [0, 10],
    imageMimes: ["image/jpeg", "image/png", "image/webp"],
    video: true,
    videoMimes: ["video/mp4", "video/quicktime"],
    mediaOptional: true,
  },
};

export const mediaRulesFor = (provider) => PROVIDER_MEDIA_RULES[provider] ?? PROVIDER_MEDIA_RULES.simulation;

export const isVideoAsset = (asset) => asset?.file_type === "video";
export const isImageAsset = (asset) => asset?.file_type === "image";

/**
 * English wording for each compatibility finding. The browser translates the same
 * findings through `media.compat.*`, so the interface and the server never disagree
 * about which rule fired.
 */
const ISSUE_TEXT = {
  needsMedia: (p) => `${p.provider} needs at least one image or video.`,
  mixedMedia: () => "A post can attach either one video or a set of images, not both.",
  minImages: (p) => `${p.provider} needs at least ${p.min} image.`,
  maxImages: (p) => `${p.provider} accepts at most ${p.max} images per post.`,
  imageFormat: (p) => `${p.name} is not a format ${p.provider} accepts for feed posts.`,
  videoUnsupported: (p) => `${p.provider} video publishing is not supported by this adapter.`,
  singleVideo: () => "Only one video can be attached to a post.",
  videoFormat: (p) => `${p.name} is not a format ${p.provider} accepts.`,
  igReelOnly: () => "Instagram publishes video only as a Reel. Choose a reel format before scheduling.",
  processing: (p) => `${p.name} is still being processed.`,
  rejected: (p) => `${p.name} failed validation and cannot be published.`,
  archived: (p) => `${p.name} is archived. Restore it before scheduling.`,
  igCrop: () => "Instagram crops images to between 4:5 and 1.91:1. Check the preview.",
};

const formatIssue = (issue) => (ISSUE_TEXT[issue.code] ? ISSUE_TEXT[issue.code](issue.params) : "");

/**
 * Decides whether a set of attached assets may be published to a provider in the
 * requested format. Returns advisory data; the server enforces it again.
 *
 * `errorIssues` / `warningIssues` carry the code and its parameters so the interface
 * can render the finding in the reader's language; `errors` / `warnings` carry the
 * English sentence the server reports.
 */
export function mediaCompatibility({ provider, format, assets = [] }) {
  const rules = mediaRulesFor(provider);
  const errorIssues = [];
  const warningIssues = [];
  const images = assets.filter(isImageAsset);
  const videos = assets.filter(isVideoAsset);
  const isVideoFormat = /reel|video|short/i.test(String(format ?? ""));

  if (!assets.length) {
    if (!rules.mediaOptional) {
      errorIssues.push({ code: "needsMedia", params: { provider: rules.label } });
    }
    return {
      ok: errorIssues.length === 0,
      errorIssues,
      warningIssues,
      errors: errorIssues.map(formatIssue),
      warnings: [],
      images: 0,
      videos: 0,
    };
  }

  if (assets.length > 1 && videos.length) {
    errorIssues.push({ code: "mixedMedia", params: {} });
  }

  if (images.length) {
    const [min, max] = rules.images;
    if (images.length < min) errorIssues.push({ code: "minImages", params: { provider: rules.label, min } });
    if (images.length > max) errorIssues.push({ code: "maxImages", params: { provider: rules.label, max } });
    for (const asset of images) {
      if (!rules.imageMimes.includes(asset.mime_type)) {
        errorIssues.push({
          code: "imageFormat",
          params: { name: asset.display_name || "", provider: rules.label },
        });
      }
    }
  }

  if (videos.length) {
    if (!rules.video) errorIssues.push({ code: "videoUnsupported", params: { provider: rules.label } });
    if (videos.length > 1) errorIssues.push({ code: "singleVideo", params: {} });
    for (const asset of videos) {
      if (!rules.videoMimes.includes(asset.mime_type)) {
        errorIssues.push({ code: "videoFormat", params: { name: asset.display_name || "", provider: rules.label } });
      }
    }
    if (provider === "instagram" && !isVideoFormat) {
      warningIssues.push({ code: "igReelOnly", params: {} });
    }
  }

  for (const asset of assets) {
    const name = asset.display_name || "";
    if (asset.processing_status && asset.processing_status !== "ready") {
      errorIssues.push({ code: "processing", params: { name } });
    }
    if (asset.validation_status === "rejected") {
      errorIssues.push({ code: "rejected", params: { name } });
    }
    if (asset.archived) {
      errorIssues.push({ code: "archived", params: { name } });
    }
  }

  if (provider === "instagram" && images.length && !videos.length) {
    const odd = images.find((a) => a.width && a.height && Math.abs(a.width / a.height - 1) > 0.25);
    if (odd) warningIssues.push({ code: "igCrop", params: {} });
  }

  return {
    ok: errorIssues.length === 0,
    errorIssues,
    warningIssues,
    errors: errorIssues.map(formatIssue),
    warnings: warningIssues.map(formatIssue),
    images: images.length,
    videos: videos.length,
  };
}

/** Translation key for the posting shape implied by an attachment set. */
export function postShapeKey({ provider, format, assets = [] }) {
  const videos = assets.filter(isVideoAsset).length;
  const images = assets.filter(isImageAsset).length;
  if (provider === "instagram") {
    if (videos) return "mediaShape.igReel";
    if (images > 1) return "mediaShape.igCarousel";
    return "mediaShape.igImage";
  }
  if (videos) return "mediaShape.fbVideo";
  if (images > 1) return "mediaShape.fbMulti";
  return "mediaShape.fbPage";
}
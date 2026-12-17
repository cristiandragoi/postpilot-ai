import { platformLabel } from "@/lib/content-meta";
import { mediaCompatibility, mediaRulesFor } from "@/lib/media-meta";
import { providerForConnection } from "./providers";

/**
 * Capability-aware content validation.
 *
 * Pure and provider-independent: the rules come from the provider descriptor, not
 * from hard-coded branches in a component. The result is advisory data the server
 * acts on and the UI renders, so a rule change is a change to the descriptor.
 *
 * `limitsVerified: false` is surfaced to the caller on purpose — provisional
 * limits are labelled as such instead of being presented as provider facts.
 */
export function validateForConnection({ connection, content, media }) {
  const errors = [];
  const warnings = [];
  const provider = providerForConnection(connection);

  if (!provider) {
    return {
      ok: false,
      errors: [{ code: "unknown_provider", field: "connection", message: "This connection has no known provider." }],
      warnings,
      provider: null,
      limitsVerified: false,
      limitsNote: "",
    };
  }

  const simulated = provider.simulated === true;
  const limits = provider.limits ?? {};
  const caption = String(content?.caption || content?.body || "").trim();
  const hashtags = Array.isArray(content?.hashtags) ? content.hashtags.filter(Boolean) : [];
  const push = (list, code, field, message) => list.push({ code, field, message });

  // The account must be able to represent the platform the content was written for.
  if (content?.platform && content.platform !== provider.id) {
    push(
      errors,
      "platform_mismatch",
      "platform",
      `This content is written for ${platformLabel(content.platform)}, but the account is a ${provider.label} account.`,
    );
  }

  if (!caption) {
    push(errors, "empty_content", "caption", "There is no caption or body text to publish.");
  }

  if (limits.captionMax && caption.length > limits.captionMax) {
    push(
      errors,
      "caption_too_long",
      "caption",
      `The caption is ${caption.length} characters; ${provider.label} accepts up to ${limits.captionMax}.`,
    );
  }

  if (limits.titleMax && String(content?.title ?? "").length > limits.titleMax) {
    push(warnings, "title_too_long", "title", `The title is longer than ${limits.titleMax} characters and will be truncated.`);
  }

  if (hashtags.length) {
    if (limits.hashtags === false) {
      push(warnings, "hashtags_unsupported", "hashtags", `${provider.label} does not use hashtags; they will not be published as tags.`);
    } else if (limits.hashtagMax && hashtags.length > limits.hashtagMax) {
      push(errors, "too_many_hashtags", "hashtags", `${hashtags.length} hashtags exceed the ${limits.hashtagMax} allowed.`);
    }
  }

  if (limits.links === false && /https?:\/\//i.test(caption)) {
    push(warnings, "links_unsupported", "caption", `${provider.label} does not make caption links clickable.`);
  }

  // Media: the provider's own rules decide, and they are enforced again at dispatch.
  // `media` is the resolved asset list; when the caller did not resolve it (preview),
  // formats are not guessed and the result says so instead of passing silently.
  const attached = Array.isArray(content?.media_ids) ? content.media_ids.filter(Boolean).length : 0;
  const providerKey = simulated ? "simulation" : provider.id;
  const mediaRules = mediaRulesFor(providerKey);

  if (!attached && !mediaRules.mediaOptional) {
    push(errors, "media_required", "media", `${provider.label} requires at least one image or video.`);
  } else if (attached && Array.isArray(media)) {
    const compat = mediaCompatibility({ provider: providerKey, format: content?.format, assets: media });
    for (const message of compat.errors) push(errors, "media_incompatible", "media", message);
    for (const message of compat.warnings) push(warnings, "media_note", "media", message);
  } else if (attached) {
    push(
      warnings,
      "media_unverified",
      "media",
      "Attached media could not be checked against this account's format rules yet.",
    );
  }

  if (limits.videoMax === 0 && /video|reel|short|tiktok/i.test(String(content?.format ?? ""))) {
    push(errors, "video_unsupported", "format", `${provider.label} does not accept video in this adapter.`);
  }

  // Permissions and account type only apply to a real connection; a simulation
  // account has no provider-issued scopes to inspect.
  if (!simulated) {
    const granted = Array.isArray(connection?.granted_scopes) ? connection.granted_scopes : [];
    const missing = (provider.requiredScopes ?? []).filter((scope) => !granted.includes(scope));
    if (missing.length) {
      push(errors, "missing_permissions", "scopes", `The connection is missing permissions: ${missing.join(", ")}.`);
    }
    if (connection?.account_type && !(provider.accountTypes ?? []).includes(connection.account_type)) {
      push(
        errors,
        "account_type_unsupported",
        "account_type",
        `${provider.label} publishing needs one of these account types: ${(provider.accountTypes ?? []).join(", ")}.`,
      );
    }
  }

  if (simulated) {
    push(warnings, "simulated_delivery", "connection", "This is a simulation account: nothing is sent to a social network.");
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    provider: { id: provider.id, label: provider.label, simulated },
    limitsVerified: provider.limitsVerified === true,
    limitsNote: provider.limitsNote ?? "",
  };
}
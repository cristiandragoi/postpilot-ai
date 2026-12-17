/** Shared vocabulary for content across the studio, calendar and server functions. */

export const PLATFORMS = [
  { id: "instagram", label: "Instagram" },
  { id: "facebook", label: "Facebook" },
  { id: "tiktok", label: "TikTok" },
  { id: "youtube", label: "YouTube" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "x", label: "X" },
  { id: "pinterest", label: "Pinterest" },
  { id: "threads", label: "Threads" },
];

export const FORMATS = [
  { id: "instagram_post", label: "Instagram post", platform: "instagram" },
  { id: "instagram_reel", label: "Instagram Reels script", platform: "instagram", video: true },
  { id: "facebook_post", label: "Facebook post", platform: "facebook" },
  { id: "tiktok_script", label: "TikTok script", platform: "tiktok", video: true },
  { id: "youtube_short", label: "YouTube Shorts script", platform: "youtube", video: true },
  { id: "youtube_description", label: "YouTube video description", platform: "youtube" },
  { id: "linkedin_post", label: "LinkedIn post", platform: "linkedin" },
  { id: "x_post", label: "X post", platform: "x" },
  { id: "carousel", label: "Carousel", platform: "instagram" },
  { id: "ad", label: "Promotional advertisement", platform: "instagram" },
  { id: "educational", label: "Educational content", platform: "linkedin" },
  { id: "storytelling", label: "Storytelling content", platform: "instagram" },
];

export const STATUSES = [
  { id: "idea", label: "Idea", tone: "gray" },
  { id: "draft", label: "Draft", tone: "gray" },
  { id: "generated", label: "Generated", tone: "blue" },
  { id: "review_required", label: "Review required", tone: "yellow" },
  { id: "approved", label: "Approved", tone: "green" },
  { id: "scheduled", label: "Scheduled", tone: "purple" },
  { id: "publishing", label: "Publishing", tone: "blue" },
  { id: "published", label: "Published", tone: "green" },
  { id: "failed", label: "Failed", tone: "red" },
  { id: "cancelled", label: "Cancelled", tone: "gray" },
  { id: "archived", label: "Archived", tone: "gray" },
];

export const STATUS_TRANSITIONS = {
  idea: ["draft", "generated", "cancelled"],
  draft: ["generated", "review_required", "approved", "scheduled", "cancelled", "archived"],
  generated: ["draft", "review_required", "approved", "scheduled", "cancelled", "archived"],
  review_required: ["approved", "draft", "scheduled", "cancelled"],
  approved: ["scheduled", "review_required", "published", "cancelled", "archived"],
  scheduled: ["approved", "review_required", "publishing", "published", "failed", "cancelled"],
  publishing: ["published", "failed", "scheduled"],
  published: ["archived"],
  failed: ["scheduled", "cancelled", "draft"],
  cancelled: ["draft", "archived"],
  archived: ["draft"],
};

export const OBJECTIVES = [
  "Grow awareness",
  "Educate the audience",
  "Drive engagement",
  "Build trust and authority",
  "Promote a product",
  "Announce news",
  "Grow followers",
  "Drive traffic",
];

export const TONES = [
  "Professional",
  "Friendly",
  "Bold",
  "Witty",
  "Warm",
  "Authoritative",
  "Playful",
  "Inspirational",
];

export const LENGTHS = [
  { id: "short", label: "Short" },
  { id: "medium", label: "Medium" },
  { id: "long", label: "Long" },
];

/**
 * Languages content can be *generated* in. This list is deliberately separate from
 * the interface languages in src/i18n: a German interface may produce Spanish posts.
 * Labels are English endonyms on purpose — a language is always shown in its own name
 * next to the value that is stored, so the choice stays unambiguous.
 */
export const LANGUAGES = [
  { id: "en", label: "English" },
  { id: "de", label: "German" },
  { id: "fr", label: "French" },
  { id: "es", label: "Spanish" },
  { id: "it", label: "Italian" },
  { id: "pt", label: "Portuguese" },
  { id: "ro", label: "Romanian" },
  { id: "pl", label: "Polish" },
  { id: "nl", label: "Dutch" },
];

export const DEFAULT_CATEGORIES = [
  { name: "Funny pets and animals", review_required: false },
  { name: "Entertainment", review_required: false },
  { name: "Business and entrepreneurship", review_required: false },
  { name: "Financial education", review_required: true },
  { name: "Personal development", review_required: false },
  { name: "Technology and artificial intelligence", review_required: false },
  { name: "Healthy eating and nutrition", review_required: true },
  { name: "Fitness and lifestyle", review_required: false },
  { name: "Relationships", review_required: false },
  { name: "Travel", review_required: false },
  { name: "Educational content", review_required: false },
  { name: "Product promotion", review_required: false },
];

/** Stable translation-id form of a stored English option value ("Grow awareness" → "grow_awareness"). */
export const slugify = (value) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

export const platformLabel = (id) => PLATFORMS.find((p) => p.id === id)?.label ?? id ?? "—";
export const statusMeta = (id) => STATUSES.find((s) => s.id === id) ?? { label: id ?? "—", tone: "gray" };
export const formatLabel = (id) => FORMATS.find((f) => f.id === id)?.label ?? id ?? "—";
export const languageLabel = (id) => LANGUAGES.find((l) => l.id === id)?.label ?? id ?? "English";

export const STATUS_TONE_CLASS = {
  gray: "bg-muted text-muted-foreground border-border",
  blue: "bg-[hsl(214_90%_96%)] text-[hsl(214_80%_38%)] border-[hsl(214_80%_88%)] dark:bg-[hsl(214_60%_18%)] dark:text-[hsl(214_90%_80%)] dark:border-[hsl(214_50%_30%)]",
  purple: "bg-accent text-accent-foreground border-primary/25",
  yellow: "bg-[hsl(43_95%_94%)] text-[hsl(35_85%_32%)] border-[hsl(43_85%_82%)] dark:bg-[hsl(35_50%_18%)] dark:text-[hsl(43_95%_78%)] dark:border-[hsl(35_45%_30%)]",
  green: "bg-[hsl(150_55%_94%)] text-[hsl(155_65%_26%)] border-[hsl(150_45%_82%)] dark:bg-[hsl(155_40%_16%)] dark:text-[hsl(150_60%_76%)] dark:border-[hsl(155_35%_28%)]",
  red: "bg-[hsl(0_80%_96%)] text-[hsl(0_65%_40%)] border-[hsl(0_70%_88%)] dark:bg-[hsl(0_40%_18%)] dark:text-[hsl(0_80%_80%)] dark:border-[hsl(0_40%_30%)]",
  pink: "bg-[hsl(330_80%_96%)] text-[hsl(330_60%_38%)] border-[hsl(330_70%_88%)] dark:bg-[hsl(330_40%_18%)] dark:text-[hsl(330_80%_82%)] dark:border-[hsl(330_40%_30%)]",
};
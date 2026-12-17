/** Client-safe research vocabulary shared by the form and the server module. */
export const RESEARCH_PLATFORMS = [
  { id: "instagram", label: "Instagram" },
  { id: "tiktok", label: "TikTok" },
  { id: "youtube", label: "YouTube" },
  { id: "facebook", label: "Facebook" },
  { id: "linkedin", label: "LinkedIn" },
  { id: "x", label: "X" },
  { id: "pinterest", label: "Pinterest" },
  { id: "web", label: "General web", labelKey: "research.page.generalWeb" },
];

/**
 * Display label for a research platform. Platform names are proper nouns and stay as
 * they are; the generic web option follows the interface language.
 */
export function researchPlatformLabel(t, id) {
  const platform = RESEARCH_PLATFORMS.find((p) => p.id === id);
  if (!platform) return t("research.page.generalPlatform");
  return platform.labelKey ? t(platform.labelKey) : platform.label;
}
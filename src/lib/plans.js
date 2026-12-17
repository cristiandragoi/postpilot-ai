/**
 * Plan catalogue. Prices and limits are proposals: they live here (and are read
 * by the server when enforcing AI limits) so they can be changed in one place.
 */
export const PLANS = {
  free: {
    id: "free",
    nameKey: "planLabels.name.free",
    taglineKey: "planLabels.tagline.free",
    name: "Free",
    price: 0,
    tagline: "Explore the studio",
    brands: 1,
    generations: 10,
    features: [
      "1 brand profile",
      "10 AI content generations / month",
      "Core AI Content Studio",
      "Manual publishing preparation",
      "Export to your channels",
    ],
  },
  creator: {
    id: "creator",
    nameKey: "planLabels.name.creator",
    taglineKey: "planLabels.tagline.creator",
    name: "Creator",
    price: 19,
    tagline: "For solo creators",
    brands: 3,
    generations: 150,
    features: [
      "3 brand profiles",
      "150 AI content generations / month",
      "Content calendar & templates",
      "Advanced generation controls",
      "Draft versioning",
    ],
  },
  professional: {
    id: "professional",
    nameKey: "planLabels.name.professional",
    taglineKey: "planLabels.tagline.professional",
    name: "Professional",
    price: 49,
    tagline: "For growing teams",
    brands: 10,
    generations: 500,
    features: [
      "10 brand profiles",
      "500 AI content generations / month",
      "Campaign planning",
      "Advanced analytics (planned)",
      "Workflow automation (planned)",
    ],
  },
  agency: {
    id: "agency",
    nameKey: "planLabels.name.agency",
    taglineKey: "planLabels.tagline.agency",
    name: "Agency",
    price: 99,
    tagline: "For agencies & studios",
    brands: 25,
    generations: 1500,
    features: [
      "25 brand profiles",
      "1,500 AI content generations / month",
      "Team collaboration (planned)",
      "Approval workflows (planned)",
      "Multi-brand management",
    ],
  },
};

export const PLAN_ORDER = ["free", "creator", "professional", "agency"];

export function planOf(id) {
  return PLANS[id] ?? PLANS.free;
}
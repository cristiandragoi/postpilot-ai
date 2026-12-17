export const RESEARCH_FILTERS = [
  { id: "all", labelKey: "research.filters.all" },
  { id: "sourced", labelKey: "research.filters.sourced" },
  { id: "checked", labelKey: "research.filters.checked" },
  { id: "interpretation", labelKey: "research.filters.interpretation" },
  { id: "hypothesis", labelKey: "research.filters.hypothesis" },
  { id: "saved", labelKey: "research.filters.saved" },
];

export const RESEARCH_STATUS_KEYS = {
  draft: "research.status.draft",
  running: "research.status.running",
  completed: "research.status.completed",
  failed: "research.status.failed",
};

/** Stored date-range values stay in English; only the rendered label is translated. */
export const RESEARCH_RANGE_KEYS = {
  "Last 7 days": "research.range.last7",
  "Last 30 days": "research.range.last30",
  "Last 90 days": "research.range.last90",
  "Last 12 months": "research.range.last12",
};

export const RESEARCH_DATE_RANGES = Object.keys(RESEARCH_RANGE_KEYS);
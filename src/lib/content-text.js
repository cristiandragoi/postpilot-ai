import { formatLabel, platformLabel } from "@/lib/content-meta";

/** Plain-text rendering of a content item, used for copy, export and previews. */
export function toPlainText(item) {
  const lines = [
    item.title || "Untitled",
    `${platformLabel(item.platform)} · ${formatLabel(item.format)}`,
    "",
    item.hook ? `HOOK\n${item.hook}\n` : "",
    item.body ? `CONTENT\n${item.body}\n` : "",
    item.caption ? `CAPTION\n${item.caption}\n` : "",
    item.hashtags?.length ? `HASHTAGS\n${item.hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ")}\n` : "",
    item.call_to_action ? `CALL TO ACTION\n${item.call_to_action}\n` : "",
    item.video_scenes?.length ? `SCENES\n${item.video_scenes.map((s, i) => `${i + 1}. ${s}`).join("\n")}\n` : "",
    item.visual_notes ? `VISUAL NOTES\n${item.visual_notes}\n` : "",
    item.suggested_format ? `SUGGESTED FORMAT\n${item.suggested_format}\n` : "",
    item.fact_check_note ? `VERIFY BEFORE PUBLISHING\n${item.fact_check_note}\n` : "",
  ];
  return lines.filter(Boolean).join("\n");
}

export function downloadText(filename, text) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export const safeFilename = (title) =>
  `${(title || "postpilot-content").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 60)}.md`;

/** Datetime-local input value for an ISO string, and back. */
export function toLocalInput(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalInput(value) {
  if (!value) return "";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "" : d.toISOString();
}

export function formatDateTime(iso, timeZone = "Europe/Berlin") {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone,
  });
}

export function formatTime(iso, timeZone = "Europe/Berlin") {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone });
}
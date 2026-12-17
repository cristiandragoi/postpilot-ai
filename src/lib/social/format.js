/** Presentation helpers for social accounts and publishing jobs. */

export function formatWhen(iso) {
  if (!iso) return "Never";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Never";
  return date.toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

/** "expired" | "soon" | "valid" | "unknown" — used to colour an authorization expiry. */
export function expiryState(iso) {
  if (!iso) return "unknown";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "unknown";
  const diff = date.getTime() - Date.now();
  if (diff <= 0) return "expired";
  if (diff < 3 * 86_400_000) return "soon";
  return "valid";
}

export const initials = (value) =>
  String(value ?? "")
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("") || "SA";
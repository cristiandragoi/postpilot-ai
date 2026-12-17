/**
 * Source-URL validation for research findings.
 *
 * Outbound fetching of arbitrary research links is deliberately DISABLED.
 *
 * Why: the runtime exposes no resolver or egress controls, so a hostname that
 * looks public can resolve to a private or internal address (DNS rebinding), and
 * that cannot be prevented from inside the request. An availability check is also
 * weak evidence — a page answering does not mean it supports the claim — so the
 * feature traded a real SSRF surface for a claim it could not honestly make.
 *
 * What remains is a pure syntax and shape check with no network access at all:
 * scheme, credentials, address literals, internal suffixes and duplicates. Every
 * finding therefore stays at the honest "AI-reported source" level.
 */

const BLOCKED_SUFFIXES = [".local", ".internal", ".localhost", ".home.arpa", ".test", ".invalid", ".onion"];
const BLOCKED_HOSTS = ["localhost", "metadata.google.internal", "instance-data", "0.0.0.0", "[::]", "::1"];

export const SOURCE_CHECK_METHOD = "url_syntax_check";
export const SOURCE_CHECK_LIMITS =
  "Only the link format was checked: scheme, credentials and whether the host is a public-looking address. The page was not fetched or read, so this does not confirm that the source exists or supports the claim.";

function isPrivateIPv4(host) {
  const match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return false;
  const [a, b] = [Number(match[1]), Number(match[2])];
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

/**
 * Returns a normalized http(s) URL string, or null when the address is not a
 * plausible public link. The WHATWG parser normalizes alternative IPv4 notations
 * (decimal, octal, hex) to dotted quads, so those are caught here too.
 */
export function safeHttpUrl(raw) {
  let url;
  try {
    url = new URL(String(raw ?? "").trim());
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host.includes(" ")) return null;
  if (BLOCKED_HOSTS.includes(host)) return null;
  if (BLOCKED_SUFFIXES.some((suffix) => host.endsWith(suffix))) return null;
  if (isPrivateIPv4(host)) return null;
  if (host.includes(":")) return null; // IPv6 literals are refused rather than range-checked
  if (!host.includes(".")) return null;
  url.hash = "";
  return url.toString();
}

/** Stable identity for a source, used for duplicate detection. */
export function normalizeSource(raw) {
  const safe = safeHttpUrl(raw);
  if (!safe) return "";
  const url = new URL(safe);
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  const path = url.pathname.replace(/\/+$/, "");
  return `${host}${path}`.toLowerCase();
}

export function sourceDomain(raw) {
  const safe = safeHttpUrl(raw);
  if (!safe) return "";
  return new URL(safe).hostname.toLowerCase().replace(/^www\./, "");
}

/** Classifies a reported link without touching the network. */
export function inspectSourceUrl(raw) {
  const value = String(raw ?? "").trim();
  if (!value) return { status: "none", safe: null, domain: "" };
  const safe = safeHttpUrl(value);
  if (!safe) return { status: "invalid", safe: null, domain: "" };
  return { status: "valid", safe, domain: sourceDomain(safe) };
}
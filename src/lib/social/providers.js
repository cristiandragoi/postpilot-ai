/**
 * Provider catalogue and the adapter contract every integration must satisfy.
 *
 * Client-safe: it describes capabilities, OAuth endpoints, scopes and validation
 * limits. It holds no client id, client secret, token or credential — nothing in this
 * file is a secret, and nothing here authorizes a real provider.
 *
 * Three layers are kept deliberately separate:
 *  - `implemented` — adapter operations that EXIST in this codebase today.
 *  - `roadmap`     — operations a future phase intends to build.
 *  - readiness     — whether the operator configuration needed to use the adapter is
 *                    present. Readiness is computed on the server (see provider-fns),
 *                    because it depends on secrets the browser must never see.
 *
 * A real provider adapter is only "ready" when an OAuth app (client id + secret) and
 * the credential vault key are configured. Until then it reports
 * CONFIGURATION_REQUIRED instead of pretending to work.
 */

export const ADAPTER_OPERATIONS = [
  { id: "authorization", label: "Authorization" },
  { id: "callback", label: "Callback handling" },
  { id: "resource_discovery", label: "Resource discovery" },
  { id: "account_selection", label: "Account selection" },
  { id: "validation", label: "Connection validation" },
  { id: "token_refresh", label: "Token refresh" },
  { id: "revocation", label: "Revocation" },
  { id: "capability_discovery", label: "Capability discovery" },
  { id: "content_validation", label: "Content validation" },
  { id: "media_validation", label: "Media validation" },
  { id: "publishing", label: "Publishing" },
  { id: "delivery_reconciliation", label: "Delivery reconciliation" },
  { id: "disconnection", label: "Disconnection" },
];

export const PROVIDER_STATES = {
  READY: "READY",
  CONFIGURATION_REQUIRED: "CONFIGURATION_REQUIRED",
  UNVERIFIED: "UNVERIFIED",
  UNAVAILABLE: "UNAVAILABLE",
};

/** Limits below are reference values only. They are not verified against provider documentation. */
const PROVISIONAL = {
  limitsVerified: false,
  limitsNote:
    "Provisional reference values, not verified against official provider documentation. They will be confirmed when that adapter is built.",
};

const REQUIREMENT_NOTE =
  "Publishing to this provider needs an OAuth application registered by the workspace operator (client id and secret) and the credential vault key. Neither is configured yet, so the adapter reports CONFIGURATION_REQUIRED instead of faking a connection. A simulation account exercises the same lifecycle without contacting the network.";

/**
 * `oauth` is declarative provider metadata, not a credential. The client id, client
 * secret and state signing key are read from app secrets on the server only.
 * `discovery` names the resource-discovery routine that is implemented for this
 * provider; `null` means the routine is not written yet and the adapter reports
 * UNVERIFIED for that step.
 */
const real = (config) => ({
  mode: "oauth",
  blockedReason: REQUIREMENT_NOTE,
  requirementNote: REQUIREMENT_NOTE,
  // Same note for the browser, which renders it in the reader's language.
  requirementKey: "providerNotes.requirement",
  implemented: config.implemented ?? ["authorization", "callback", "account_selection", "token_refresh", "revocation"],
  ...PROVISIONAL,
  ...config,
  roadmap: config.roadmap ?? ADAPTER_OPERATIONS.map((op) => op.id),
});

/**
 * Meta Graph API version. Verified against Meta's documentation on 2026-12-14:
 * v26.0 is the current version and each version lives about two years. The previous
 * value here (v19.0) is removed at Meta, so a token or authorize call against it would
 * fail. Changing the version is a one-line change on purpose — the endpoints below are
 * built from it rather than repeated.
 */
export const META_GRAPH_VERSION = "v26.0";
export const META_GRAPH_URL = `https://graph.facebook.com/${META_GRAPH_VERSION}`;

const META_OAUTH = {
  authorize_url: `https://www.facebook.com/${META_GRAPH_VERSION}/dialog/oauth`,
  token_url: `${META_GRAPH_URL}/oauth/access_token`,
  graph_url: META_GRAPH_URL,
  graph_version: META_GRAPH_VERSION,
  // Meta issues no refresh token, and a Page token is NOT refreshed. Meta's "Long-lived
  // access tokens" guide states that a Page token derived from a long-lived user token
  // "do[es] not have an expiration date" and is only invalidated when the user token is
  // revoked, the password changes or the person loses their Page role. `fb_exchange_token`
  // is a USER-token grant, so the Page credential is re-derived from the stored long-lived
  // user token with `GET /me/accounts` instead — never exchanged.
  refresh: "page_token_rederive",
  user_token_exchange: "fb_exchange_token",
  // The long-lived user token cannot be extended: after ~60 days the person reauthorizes.
  user_token_lifetime_days: 60,
  // A discovered resource must carry its own credential; the user token is not a
  // substitute for a Page token when publishing as the Page.
  resource_token_required: true,
  pkce: false,
  client_id_secret: "OAUTH_FACEBOOK_CLIENT_ID",
  client_secret_secret: "OAUTH_FACEBOOK_CLIENT_SECRET",
  idempotency: "none",
  // Documented, not exercised: no Meta app exists yet, so no call has been made.
  verified: false,
  documentation_checked: "2026-12-14",
};

export const PROVIDERS = [
  real({
    id: "facebook",
    label: "Facebook Pages",
    accountTypes: ["page"],
    requiredScopes: ["pages_show_list", "pages_read_engagement", "pages_manage_posts"],
    oauth: { ...META_OAUTH, discovery: "facebook_pages", multi_resource: true, resource_kind: "page" },
    limits: { captionMax: 63206, imageMax: 10, videoMax: 1, hashtags: true, hashtagMax: 30, links: true, mediaRequired: false },
  }),
  real({
    id: "instagram",
    label: "Instagram Professional",
    accountTypes: ["instagram_business"],
    requiredScopes: ["instagram_basic", "instagram_content_publish", "pages_show_list", "pages_read_engagement"],
    oauth: { ...META_OAUTH, discovery: "instagram_professional", multi_resource: true, resource_kind: "instagram_business" },
    // Meta documents 100 API-published posts per rolling 24 hours per account, with a
    // carousel counting as one post. Meta's own reference page has said 50 in places,
    // so the number is treated as a documented ceiling to re-read, never as a constant
    // to trust: the adapter also asks the provider for its live remaining quota.
    limits: { captionMax: 2200, imageMax: 10, videoMax: 1, hashtags: true, hashtagMax: 30, links: false, mediaRequired: true },
    publishing_limit: { posts: 100, window_hours: 24, checked: "2026-12-14", note: "Carousels count as one post." },
  }),
  real({
    id: "linkedin",
    label: "LinkedIn",
    accountTypes: ["profile", "organization"],
    requiredScopes: ["w_member_social", "r_liteprofile"],
    oauth: {
      authorize_url: "https://www.linkedin.com/oauth/v2/authorization",
      token_url: "https://www.linkedin.com/oauth/v2/accessToken",
      refresh: "refresh_token",
      pkce: true,
      client_id_secret: "OAUTH_LINKEDIN_CLIENT_ID",
      client_secret_secret: "OAUTH_LINKEDIN_CLIENT_SECRET",
      discovery: "linkedin_resources",
      multi_resource: true,
      resource_kind: "organization",
      idempotency: "none",
      verified: false,
    },
    limits: { captionMax: 3000, imageMax: 20, videoMax: 1, hashtags: true, hashtagMax: 30, links: true, mediaRequired: false },
  }),
  real({
    id: "tiktok",
    label: "TikTok",
    accountTypes: ["business"],
    requiredScopes: ["video.publish", "video.list", "user.info.basic"],
    oauth: {
      authorize_url: "https://www.tiktok.com/v2/auth/authorize/",
      token_url: "https://open.tiktokapis.com/v2/oauth/token/",
      pkce: true,
      client_id_secret: "OAUTH_TIKTOK_CLIENT_ID",
      client_secret_secret: "OAUTH_TIKTOK_CLIENT_SECRET",
      discovery: null,
      multi_resource: false,
      resource_kind: "business",
      idempotency: "none",
      verified: false,
    },
    limits: { captionMax: 2200, imageMax: 0, videoMax: 1, hashtags: true, hashtagMax: 30, links: false, mediaRequired: true },
  }),
  real({
    id: "youtube",
    label: "YouTube",
    accountTypes: ["channel"],
    requiredScopes: ["youtube.upload"],
    oauth: {
      authorize_url: "https://accounts.google.com/o/oauth2/v2/auth",
      token_url: "https://oauth2.googleapis.com/token",
      pkce: true,
      client_id_secret: "OAUTH_YOUTUBE_CLIENT_ID",
      client_secret_secret: "OAUTH_YOUTUBE_CLIENT_SECRET",
      discovery: null,
      multi_resource: true,
      resource_kind: "channel",
      idempotency: "none",
      verified: false,
    },
    limits: { captionMax: 5000, titleMax: 100, imageMax: 0, videoMax: 1, hashtags: true, hashtagMax: 15, links: true, mediaRequired: true },
  }),
  real({
    id: "pinterest",
    label: "Pinterest",
    accountTypes: ["board"],
    requiredScopes: ["boards:read", "pins:write"],
    oauth: {
      authorize_url: "https://www.pinterest.com/oauth/",
      token_url: "https://api.pinterest.com/v5/oauth/token",
      pkce: false,
      client_id_secret: "OAUTH_PINTEREST_CLIENT_ID",
      client_secret_secret: "OAUTH_PINTEREST_CLIENT_SECRET",
      discovery: null,
      multi_resource: true,
      resource_kind: "board",
      idempotency: "none",
      verified: false,
    },
    limits: { captionMax: 500, imageMax: 1, videoMax: 1, hashtags: false, hashtagMax: 0, links: true, mediaRequired: true },
  }),
  real({
    id: "threads",
    label: "Threads",
    accountTypes: ["professional"],
    requiredScopes: ["threads_basic", "threads_content_publish"],
    oauth: {
      authorize_url: "https://threads.net/oauth/authorize",
      token_url: "https://graph.threads.net/oauth/access_token",
      pkce: false,
      client_id_secret: "OAUTH_THREADS_CLIENT_ID",
      client_secret_secret: "OAUTH_THREADS_CLIENT_SECRET",
      discovery: null,
      multi_resource: false,
      resource_kind: "professional",
      idempotency: "none",
      verified: false,
    },
    limits: { captionMax: 500, imageMax: 10, videoMax: 1, hashtags: false, hashtagMax: 1, links: true, mediaRequired: false },
  }),
  real({
    id: "x",
    label: "X",
    accountTypes: ["profile"],
    requiredScopes: ["tweet.read", "tweet.write", "users.read"],
    oauth: {
      authorize_url: "https://twitter.com/i/oauth2/authorize",
      token_url: "https://api.twitter.com/2/oauth2/token",
      pkce: "required",
      client_id_secret: "OAUTH_X_CLIENT_ID",
      client_secret_secret: "OAUTH_X_CLIENT_SECRET",
      discovery: null,
      multi_resource: false,
      resource_kind: "profile",
      idempotency: "none",
      verified: false,
    },
    limits: { captionMax: 280, imageMax: 4, videoMax: 1, hashtags: true, hashtagMax: 30, links: true, mediaRequired: false },
  }),
  {
    id: "simulation",
    label: "Simulation",
    mode: "simulation",
    blockedReason: "",
    requirementNote: "",
    description:
      "Internal test double. It runs the real publishing lifecycle — validation, idempotency, retries, uncertain delivery — and never contacts a social network.",
    accountTypes: ["simulation"],
    requiredScopes: ["simulation.publish"],
    // The simulation adapter validates against the limits of the platform it stands in for.
    limitsVerified: false,
    limitsNote: "Validation uses the provisional limits of the simulated platform.",
    oauth: null,
    implemented: [
      "validation",
      "capability_discovery",
      "content_validation",
      "media_validation",
      "publishing",
      "delivery_reconciliation",
      "disconnection",
    ],
    roadmap: [],
    limits: { captionMax: 63206, imageMax: 10, videoMax: 1, hashtags: true, hashtagMax: 30, links: true, mediaRequired: false },
  },
];

export const providerById = (id) => PROVIDERS.find((p) => p.id === id) ?? null;

export const SIMULATION_PROVIDER = providerById("simulation");

/** Providers that can be connected today without operator configuration (only simulation). */
export const CONNECTABLE_PROVIDERS = PROVIDERS.filter((p) => p.mode === "simulation");

/** Real providers, in catalogue order. */
export const REAL_PROVIDERS = PROVIDERS.filter((p) => p.mode === "oauth");

/** @deprecated Kept so older imports keep working; real providers are OAuth adapters now. */
export const BLOCKED_PROVIDERS = REAL_PROVIDERS;

/** Platforms a simulation account can stand in for. */
export const SIMULATED_PLATFORMS = REAL_PROVIDERS.map((p) => ({ id: p.id, label: p.label }));

/** Providers with a written resource-discovery routine. */
export const DISCOVERABLE_PROVIDERS = REAL_PROVIDERS.filter((p) => !!p.oauth?.discovery);

/**
 * The provider whose rules apply to a connection. A simulation account resolves to
 * the platform it simulates, so capability validation is exercised against real
 * limits while delivery stays simulated.
 */
export function providerForConnection(connection) {
  if (!connection) return null;
  if (connection.provider === "simulation") {
    const platform = providerById(connection.simulated_platform);
    return platform ? { ...platform, simulated: true } : { ...SIMULATION_PROVIDER, simulated: true };
  }
  const provider = providerById(connection.provider);
  return provider ? { ...provider, simulated: false } : null;
}

/** Capability discovery: every adapter operation with whether it exists today. */
export function capabilitiesOf(provider) {
  if (!provider) return [];
  return ADAPTER_OPERATIONS.map((op) => ({
    ...op,
    implemented: (provider.implemented ?? []).includes(op.id),
  }));
}

export function providerLabel(id) {
  return providerById(id)?.label ?? id ?? "—";
}

/** True when one authorization can expose several pages, channels or organizations. */
export const supportsMultipleResources = (provider) => !!provider?.oauth?.multi_resource;

/** The provider's own idempotency story. Nothing here claims exactly-once delivery. */
export const idempotencyOf = (provider) => provider?.oauth?.idempotency ?? "none";
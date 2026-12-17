import { createFileRoute } from "@tanstack/react-router";
import { googleConfigured, secrets } from "@/lib/local/secrets.server";
import { ensureGoogleAccount, openSession } from "@/lib/local/store.server";

function safeReturn(from, origin) {
  try {
    const url = new URL(from || "/", origin);
    if (url.origin !== origin) return "/";
    return `${url.pathname}${url.search}`;
  } catch {
    return "/";
  }
}

export const Route = createFileRoute("/api/public-routes/google/callback")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const current = new URL(request.url);
        const code = current.searchParams.get("code");
        const state = current.searchParams.get("state") || "";
        const from = safeReturn(decodeURIComponent(state.split(".").slice(1).join(".") || "/"), current.origin);
        if (!googleConfigured() || !code) {
          return Response.json({ error: "Google sign-in did not return a code." }, { status: 400 });
        }
        const redirectUri =
          secrets.get("GOOGLE_REDIRECT_URI") || `${current.origin}/api/public-routes/google/callback`;
        const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            code,
            client_id: secrets.get("GOOGLE_CLIENT_ID"),
            client_secret: secrets.get("GOOGLE_CLIENT_SECRET"),
            redirect_uri: redirectUri,
            grant_type: "authorization_code",
          }),
        });
        const tokenBody = await tokenResponse.json().catch(() => ({}));
        if (!tokenResponse.ok) {
          return Response.json({ error: "Google did not accept the sign-in." }, { status: 401 });
        }
        const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
          headers: { Authorization: `Bearer ${tokenBody.access_token}` },
        });
        const profile = await profileResponse.json().catch(() => ({}));
        if (!profile.email) return Response.json({ error: "Google did not share an email." }, { status: 400 });
        const userId = ensureGoogleAccount(profile.email, profile.name || "");
        const token = openSession(userId);
        const page = `<!doctype html><meta charset="utf-8"><script>localStorage.setItem("postpilot_access_token",${JSON.stringify(token)});location.replace(${JSON.stringify(from)});</script>`;
        return new Response(page, { headers: { "content-type": "text/html; charset=utf-8" } });
      },
    },
  },
});

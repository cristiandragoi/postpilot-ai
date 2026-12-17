import { randomBytes } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { googleConfigured, secrets } from "@/lib/local/secrets.server";

export const Route = createFileRoute("/api/public-routes/google")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (!googleConfigured()) {
          return Response.json(
            {
              error: "Google sign-in needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env.",
            },
            { status: 501 },
          );
        }
        const current = new URL(request.url);
        const from = current.searchParams.get("from_url") || "/";
        const redirectUri =
          secrets.get("GOOGLE_REDIRECT_URI") || `${current.origin}/api/public-routes/google/callback`;
        const state = `${randomBytes(16).toString("hex")}.${encodeURIComponent(from)}`;
        const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
        url.searchParams.set("client_id", secrets.get("GOOGLE_CLIENT_ID"));
        url.searchParams.set("redirect_uri", redirectUri);
        url.searchParams.set("response_type", "code");
        url.searchParams.set("scope", "openid email profile");
        url.searchParams.set("state", state);
        return Response.redirect(url.toString(), 302);
      },
    },
  },
});

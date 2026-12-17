import { createFileRoute } from "@tanstack/react-router";
import { completeProviderAuthorization } from "@/lib/social/provider-auth.server";

/**
 * OAuth callback for real providers.
 *
 * Public by necessity: the browser arrives here from the provider with no Base44 token.
 * It is not an open door — the signed `state` proves the request was started by this app
 * for this workspace and provider, the nonce is single-use (a replay is refused), and the
 * callback expires after ten minutes. Nothing is authorized without a valid state.
 *
 * Configure the provider's redirect URL to:
 *   <app-url>/api/public-routes/oauth-callback
 * and set the same value in the OAUTH_REDIRECT_URI app secret.
 */
export const Route = createFileRoute("/api/public-routes/oauth-callback")({
  server: {
    handlers: {
      GET: async ({ request, context }) => {
        const url = new URL(request.url);
        const state = url.searchParams.get("state") ?? "";
        const code = url.searchParams.get("code") ?? "";
        const error = url.searchParams.get("error") ?? "";

        if (!state) {
          return Response.json({ error: "Missing authorization state" }, { status: 400 });
        }

        const db = context.getBase44().asServiceRole;
        const result = await completeProviderAuthorization({ db, state, code, error: error || undefined });

        const target = new URL("/social", url.origin);
        target.searchParams.set("authorization", result.ok ? "connected" : result.code ?? "failed");
        if (result.ok) target.searchParams.set("accounts", String(result.connections ?? 0));
        return Response.redirect(target.toString(), 302);
      },
    },
  },
});
import { createFileRoute } from "@tanstack/react-router";
import { googleConfigured } from "@/lib/local/secrets.server";

export const Route = createFileRoute("/api/public-routes/login-info")({
  server: {
    handlers: {
      GET: async () =>
        Response.json({
          auth_config: { mfa_policy: "optional" },
          google_ready: googleConfigured(),
        }),
    },
  },
});

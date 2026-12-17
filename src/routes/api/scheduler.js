import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { runSchedulerTick } from "@/lib/social/scheduler.server";

/**
 * Scheduler tick endpoint.
 *
 * Called by the "Publishing Scheduler" workflow (a five-minute cron cadence) as the
 * workflow's creator. It is not an open endpoint: the caller must be signed in AND an
 * app admin, otherwise 403. No shared secret is used and nothing is executed for an
 * anonymous request.
 */
export const Route = createFileRoute("/api/scheduler")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      POST: async ({ context }) => {
        if (context.user?.role !== "admin") {
          return Response.json({ error: "Forbidden" }, { status: 403 });
        }
        const db = context.getBase44().asServiceRole;
        const result = await runSchedulerTick(db, context.user, { trigger: "scheduled" });
        return Response.json(result);
      },
    },
  },
});
import { createServerFn } from "@tanstack/react-start";
import { requireUser } from "@/lib/auth-middleware";
import { integrationStatus } from "@/lib/integration-status.server";

/** Operator diagnostics for the integration status page. Admin-only, enforced server-side. */
export const getIntegrationStatus = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => integrationStatus(context.getBase44().asServiceRole, context.user));
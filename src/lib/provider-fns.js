import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { svc } from "@/lib/workspace.server";
import {
  listResources,
  readinessForWorkspace,
  revokeConnection,
  selectResource,
  startAuthorization,
} from "@/lib/social/provider-auth.server";

/**
 * Client-callable wrappers for real provider OAuth. All logic and every secret stay in
 * the server module; these handlers only validate input and forward the caller.
 */

const PROVIDER_IDS = ["facebook", "instagram", "linkedin", "tiktok", "youtube", "pinterest", "threads", "x"];

export const getProviderReadiness = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1) }))
  .handler(({ data, context }) => readinessForWorkspace(svc(context), context.user.id, data.workspace_id));

export const startProviderAuthorization = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), provider: z.enum(PROVIDER_IDS) }))
  .handler(({ data, context }) =>
    startAuthorization(svc(context), context.user, { workspaceId: data.workspace_id, providerId: data.provider }),
  );

export const listConnectionResources = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), connection_id: z.string().min(1) }))
  .handler(({ data, context }) =>
    listResources(svc(context), context.user.id, { workspaceId: data.workspace_id, connectionId: data.connection_id }),
  );

export const selectConnectionResource = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({ workspace_id: z.string().min(1), connection_id: z.string().min(1), resource_id: z.string().min(1).max(120) }),
  )
  .handler(({ data, context }) =>
    selectResource(svc(context), context.user, {
      workspaceId: data.workspace_id,
      connectionId: data.connection_id,
      resourceId: data.resource_id,
    }),
  );

export const revokeProviderConnection = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), connection_id: z.string().min(1) }))
  .handler(({ data, context }) =>
    revokeConnection(svc(context), context.user, { workspaceId: data.workspace_id, connectionId: data.connection_id }),
  );
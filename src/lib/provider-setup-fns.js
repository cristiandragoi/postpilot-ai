import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import {
  assignConnectionBrand,
  listResources,
  providerMatrix,
  selectResource,
  startAuthorization,
} from "@/lib/social/provider-auth.server";

/**
 * Server functions for the connection wizard. Every one of them re-checks workspace
 * membership inside the domain module; none of them accepts a provider credential.
 */

export const getProviderReadiness = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) =>
    providerMatrix(context.getBase44().asServiceRole),
  );

export const beginProviderAuthorization = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), provider_id: z.string().min(1).max(40) }))
  .handler(async ({ data, context }) =>
    startAuthorization(context.getBase44().asServiceRole, context.user, {
      workspaceId: data.workspace_id,
      providerId: data.provider_id,
    }),
  );

export const listProviderResources = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), connection_id: z.string().min(1) }))
  .handler(async ({ data, context }) =>
    listResources(context.getBase44().asServiceRole, context.user.id, {
      workspaceId: data.workspace_id,
      connectionId: data.connection_id,
    }),
  );

export const chooseProviderResource = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      workspace_id: z.string().min(1),
      connection_id: z.string().min(1),
      resource_id: z.string().min(1).max(120),
    }),
  )
  .handler(async ({ data, context }) =>
    selectResource(context.getBase44().asServiceRole, context.user, {
      workspaceId: data.workspace_id,
      connectionId: data.connection_id,
      resourceId: data.resource_id,
    }),
  );

export const setConnectionBrand = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      workspace_id: z.string().min(1),
      connection_id: z.string().min(1),
      brand_id: z.string().max(60),
    }),
  )
  .handler(async ({ data, context }) =>
    assignConnectionBrand(context.getBase44().asServiceRole, context.user, {
      workspaceId: data.workspace_id,
      connectionId: data.connection_id,
      brandId: data.brand_id,
    }),
  );
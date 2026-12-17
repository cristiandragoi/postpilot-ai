import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import {
  addCustomProvider,
  listAiSettings,
  listGoogleAuth,
  removeCustomProvider,
  removeGoogleAuth,
  saveAiSettings,
  saveGoogleAuth,
} from "@/lib/local/ai-settings.server";

const update = z.object({
  id: z.string().min(1).max(80),
  apiKey: z.string().max(500).optional(),
  baseUrl: z.string().max(300).optional(),
  model: z.string().max(120).optional(),
  clear: z.boolean().optional(),
});

export const getAiSettings = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(({ context }) => ({ ...listAiSettings(context.user.id), google: listGoogleAuth(context.user.id) }));

export const saveProviderSettings = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      workspace_id: z.string().min(1),
      selected: z.string().max(80).optional(),
      updates: z.array(update).max(40).optional(),
    }),
  )
  .handler(async ({ data, context }) => saveAiSettings(context.user, data.workspace_id, data));

export const addCustomAiProvider = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      workspace_id: z.string().min(1),
      name: z.string().min(1).max(80),
      apiKey: z.string().min(1).max(500),
      baseUrl: z.string().min(1).max(300),
      model: z.string().max(120).optional(),
    }),
  )
  .handler(async ({ data, context }) => addCustomProvider(context.user, data.workspace_id, data));

export const deleteCustomAiProvider = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(80) }))
  .handler(({ data, context }) => removeCustomProvider(context.user.id, data.id));

export const saveGoogleConnection = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      workspace_id: z.string().min(1),
      id: z.string().max(80).optional(),
      email: z.string().min(3).max(160),
      clientId: z.string().min(1).max(300),
      clientSecret: z.string().max(500).optional(),
    }),
  )
  .handler(async ({ data, context }) => saveGoogleAuth(context.user, data.workspace_id, data));

export const deleteGoogleConnection = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(80) }))
  .handler(({ data, context }) => removeGoogleAuth(context.user.id, data.id));

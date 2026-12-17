import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { membershipFor, svc } from "@/lib/workspace.server";
import { listNotifications, markAllRead, markRead } from "@/lib/notifications.server";

/** Client-callable wrappers for in-app notifications. Every call is workspace-scoped. */

export const listWorkspaceNotifications = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), limit: z.number().int().min(1).max(100).optional() }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    await membershipFor(db, context.user.id, data.workspace_id);
    const items = await listNotifications(db, context.user.id, data.workspace_id, { limit: data.limit ?? 30 });
    return { items, unread: items.filter((n) => !n.read).length };
  });

export const markNotificationRead = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    await membershipFor(db, context.user.id, data.workspace_id);
    return markRead(db, context.user.id, data.workspace_id, data.id);
  });

export const markAllNotificationsRead = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    await membershipFor(db, context.user.id, data.workspace_id);
    return markAllRead(db, context.user.id, data.workspace_id);
  });
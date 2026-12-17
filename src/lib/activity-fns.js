import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { all, svc, membershipFor } from "@/lib/workspace.server";

/**
 * The user-facing activity feed. It reads only ActivityEvent rows, so the
 * security-sensitive AuditLog detail never reaches the browser.
 */
export const listActivity = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      workspace_id: z.string().min(1),
      type: z.string().max(30).optional(),
      brand_id: z.string().max(60).optional(),
      actor_id: z.string().max(60).optional(),
      days: z.number().int().min(1).max(180).optional(),
      status: z.string().max(20).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = svc(context);
    await membershipFor(db, context.user.id, data.workspace_id);

    const query = { workspace_id: data.workspace_id };
    if (data.type) query.type = data.type;
    if (data.brand_id) query.brand_id = data.brand_id;
    if (data.actor_id) query.actor_id = data.actor_id;
    if (data.status) query.status = data.status;
    if (data.days) {
      query.created_date = { $gte: new Date(Date.now() - data.days * 86400000).toISOString() };
    }

    const [events, brands] = await Promise.all([
      all(db.entities.ActivityEvent, query, { sort: "-created_date", limit: 200 }),
      all(db.entities.Brand, { workspace_id: data.workspace_id }, { limit: 100 }),
    ]);

    const brandName = Object.fromEntries(brands.map((b) => [b.id, b.name]));
    const actors = [
      ...new Map(
        events
          .filter((e) => e.actor_email)
          .map((e) => [e.actor_id || e.actor_email, { id: e.actor_id ?? "", email: e.actor_email }]),
      ).values(),
    ];

    return {
      events: events.map((e) => ({ ...e, brand_name: brandName[e.brand_id] ?? "" })),
      brands: brands.map((b) => ({ id: b.id, name: b.name })),
      actors,
    };
  });
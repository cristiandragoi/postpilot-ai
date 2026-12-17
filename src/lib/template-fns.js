import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { all, assertCanWrite, audit, membershipFor, svc } from "@/lib/workspace.server";

const KINDS = ["post", "script", "caption"];

const STARTERS = [
  {
    name: "Instagram caption",
    kind: "caption",
    platform: "instagram",
    body: "Hook:\n\nWhat changed:\n\nProof:\n\nCall to action:\n\n#brand #topic",
  },
  {
    name: "Reel script",
    kind: "script",
    platform: "instagram",
    body: "0–2s: Hook on screen and spoken.\n2–8s: The problem.\n8–20s: Three steps.\n20–25s: Result and call to action.",
  },
  {
    name: "TikTok script",
    kind: "script",
    platform: "tiktok",
    body: "Line 1: Stop-scroll line.\nLine 2: Why it matters.\nLine 3: The move to make today.\nOn-screen text:\nCaption:",
  },
  {
    name: "Short post",
    kind: "post",
    platform: "linkedin",
    body: "Opening line.\n\nOne story or fact.\n\nThe takeaway.\n\nQuestion for the reader.",
  },
];

const fields = {
  name: z.string().min(2).max(120),
  kind: z.enum(KINDS),
  platform: z.string().max(30).optional(),
  body: z.string().min(1).max(8000),
};

async function ensureStarters(db, user, workspaceId) {
  const existing = await all(db.entities.ContentTemplate, { workspace_id: workspaceId }, { limit: 1 });
  if (existing.length) return;
  for (const starter of STARTERS) {
    await db.entities.ContentTemplate.create({
      ...starter,
      workspace_id: workspaceId,
      builtin: true,
      created_by_id: user.id,
    });
  }
}

export const listTemplates = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    await membershipFor(db, context.user.id, data.workspace_id);
    await ensureStarters(db, context.user, data.workspace_id);
    return all(db.entities.ContentTemplate, { workspace_id: data.workspace_id }, { sort: "-created_date", limit: 200 });
  });

export const saveTemplate = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), id: z.string().max(80).optional(), ...fields }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const membership = await membershipFor(db, context.user.id, data.workspace_id);
    assertCanWrite(membership);
    const payload = {
      name: data.name.trim(),
      kind: data.kind,
      platform: data.platform || "",
      body: data.body,
      workspace_id: data.workspace_id,
      builtin: false,
    };
    const saved = data.id
      ? await db.entities.ContentTemplate.update(data.id, payload)
      : await db.entities.ContentTemplate.create({ ...payload, created_by_id: context.user.id });
    if (saved.workspace_id !== data.workspace_id) throw new Error("Template not found in this workspace.");
    await audit(db, context.user, data.workspace_id, "template.saved", "ContentTemplate", saved.id, saved.name);
    return saved;
  });

export const deleteTemplate = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const membership = await membershipFor(db, context.user.id, data.workspace_id);
    assertCanWrite(membership);
    const current = await db.entities.ContentTemplate.get(data.id);
    if (current.workspace_id !== data.workspace_id) throw new Error("Template not found in this workspace.");
    await db.entities.ContentTemplate.delete(data.id);
    await audit(db, context.user, data.workspace_id, "template.deleted", "ContentTemplate", data.id, current.name);
    return { ok: true };
  });

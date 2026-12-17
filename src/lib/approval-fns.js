import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { all, membershipFor, svc } from "@/lib/workspace.server";

const WAITING = ["review_required", "generated", "draft"];

const SAMPLES = [
  {
    title: "Reel script: three signs your offer is unclear",
    platform: "instagram",
    format: "instagram_reel",
    hook: "If people like the post and never ask, the offer is blurry.",
    body: "Scene 1: Say the symptom.\nScene 2: Show the confusing line on the page.\nScene 3: Replace it with who it is for, what they get, and the next step.",
    caption: "Save this before the next campaign goes out.",
    video_scenes: ["Name the symptom", "Show the blurry line", "Rewrite the offer in one sentence"],
  },
  {
    title: "Caption: behind the work",
    platform: "instagram",
    format: "instagram_post",
    hook: "The finished post hides the three drafts that came before it.",
    body: "Draft one was too clever. Draft two was too long. This one says who it helps and what to do next.",
    caption: "Comment DRAFT if you want the checklist.",
  },
  {
    title: "LinkedIn post: a lesson from a failed launch",
    platform: "linkedin",
    format: "linkedin_post",
    hook: "We shipped the campaign on time and still missed the point.",
    body: "The calendar was full. The message was not. One sentence — who it is for and what changes — would have saved the week.",
    caption: "What is the one sentence your next post has to earn?",
  },
];

export const loadApprovalQueue = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    await membershipFor(db, context.user.id, data.workspace_id);
    const existing = await all(db.entities.ContentItem, { workspace_id: data.workspace_id }, { limit: 1 });
    if (!existing.length) {
      for (const sample of SAMPLES) {
        await db.entities.ContentItem.create({
          ...sample,
          workspace_id: data.workspace_id,
          status: "review_required",
          language: "en",
          source: "sample",
          version: 1,
          hashtags: [],
          video_scenes: sample.video_scenes ?? [],
          created_by_id: context.user.id,
        });
      }
    }
    const waiting = await all(
      db.entities.ContentItem,
      { workspace_id: data.workspace_id, status: { $in: WAITING } },
      { sort: "-created_date", limit: 100 },
    );
    const approved = await all(
      db.entities.ContentItem,
      { workspace_id: data.workspace_id, status: "approved" },
      { sort: "-updated_date", limit: 20 },
    );
    return { waiting, approved };
  });

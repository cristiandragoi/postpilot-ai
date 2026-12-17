import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { PLATFORMS } from "@/lib/content-meta";
import { generateIdeaRows } from "@/lib/idea-engine.server";
import {
  all,
  svc,
  membershipFor,
  assertCanWrite,
  clip,
  guardAiRequest,
  finishUsage,
  failUsage,
  newRef,
  audit,
  logActivity,
  generateDrafts,
} from "@/lib/workspace.server";

const PLATFORM_IDS = PLATFORMS.map((p) => p.id);
const FORMAT_FOR_PLATFORM = {
  instagram: "instagram_post",
  tiktok: "tiktok_script",
  youtube: "youtube_short",
  facebook: "facebook_post",
  linkedin: "linkedin_post",
  x: "x_post",
  pinterest: "carousel",
  threads: "instagram_post",
};

const ideaFields = {
  title: z.string().min(2).max(200),
  description: z.string().max(1500).optional(),
  hook: z.string().max(400).optional(),
  angle: z.string().max(600).optional(),
  format: z.string().max(60).optional(),
  platform: z.string().max(30).optional(),
  audience: z.string().max(300).optional(),
  objective: z.string().max(200).optional(),
  effort: z.enum(["low", "medium", "high"]).optional(),
  relevance: z.number().int().min(1).max(5).optional(),
  seasonal_note: z.string().max(200).optional(),
  campaign_id: z.string().max(60).optional(),
};

export const listIdeas = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      workspace_id: z.string().min(1),
      status: z.string().max(30).optional(),
      platform: z.string().max(30).optional(),
      brand_id: z.string().max(60).optional(),
      favourite: z.boolean().optional(),
      search: z.string().max(120).optional(),
      sort: z.enum(["newest", "relevance", "title"]).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = svc(context);
    await membershipFor(db, context.user.id, data.workspace_id);

    const query = { workspace_id: data.workspace_id };
    if (data.status) query.status = data.status;
    if (data.platform) query.platform = data.platform;
    if (data.brand_id) query.brand_id = data.brand_id;
    if (data.favourite) query.favourite = true;
    if (data.search) {
      query.$or = [{ title: { $regex: data.search } }, { description: { $regex: data.search } }, { hook: { $regex: data.search } }];
    }
    const sort = data.sort === "title" ? "title" : data.sort === "relevance" ? "-relevance" : "-created_date";

    const rows = await all(db.entities.ContentIdea, query, { sort, limit: 200 });
    const brands = await all(db.entities.Brand, { workspace_id: data.workspace_id }, { limit: 100 });
    const brandName = Object.fromEntries(brands.map((b) => [b.id, b.name]));
    return rows.map((r) => ({ ...r, brand_name: brandName[r.brand_id] ?? "" }));
  });

export const generateIdeas = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      workspace_id: z.string().min(1),
      brand_id: z.string().min(1),
      count: z.number().int().min(1).max(10),
      platform: z.string().max(30).optional(),
      objective: z.string().max(200).optional(),
      audience: z.string().max(300).optional(),
      topic: z.string().max(400).optional(),
      seasonal: z.string().max(200).optional(),
      campaign_id: z.string().max(60).optional(),
      research_project_id: z.string().max(60).optional(),
      request_id: z.string().max(80).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const user = context.user;
    const membership = await membershipFor(db, user.id, data.workspace_id);
    assertCanWrite(membership);

    const brand = await db.entities.Brand.get(data.brand_id);
    if (brand.workspace_id !== data.workspace_id) throw new Error("Brand not found in this workspace.");

    const { plan, used, usageId } = await guardAiRequest(db, user, data.workspace_id, {
      action: "ai_ideas",
      requestId: data.request_id,
    });

    let researchContext = "";
    if (data.research_project_id) {
      // The project id comes from the client, so it is resolved inside this
      // workspace before its findings are read.
      const project = await db.entities.ResearchProject.get(data.research_project_id).catch(() => null);
      if (!project || project.workspace_id !== data.workspace_id) {
        throw new Error("Research project not found in this workspace.");
      }
      const findings = await all(
        db.entities.ResearchFinding,
        { project_id: project.id, workspace_id: data.workspace_id },
        { sort: "-relevance", limit: 8 },
      );
      researchContext = findings.map((f) => `- ${f.title}: ${clip(f.detail, 240)} (${f.evidence})`).join("\n");
    }

    let ideas;
    try {
      ideas = await generateIdeaRows(context, {
        brand,
        count: data.count,
        platform: data.platform ?? "",
        objective: data.objective ?? "",
        audience: data.audience ?? "",
        topic: data.topic ?? "",
        seasonal: data.seasonal ?? "",
        researchContext,
      });
    } catch (error) {
      const ref = newRef();
      console.error(`ideas.generate failed ref=${ref}`, error?.message);
      await failUsage(db, usageId);
      throw new Error(`The AI service could not generate ideas (ref ${ref}). Try again in a moment.`);
    }

    const created = await db.entities.ContentIdea.bulkCreate(
      ideas.map((idea) => ({
        workspace_id: data.workspace_id,
        brand_id: brand.id,
        campaign_id: data.campaign_id || "",
        research_project_id: data.research_project_id || "",
        title: clip(idea.title, 180) || "Untitled idea",
        description: clip(idea.description, 1200),
        hook: clip(idea.hook, 400),
        angle: clip(idea.angle, 600),
        format: clip(idea.format, 60),
        platform: PLATFORM_IDS.includes(idea.platform) ? idea.platform : data.platform || "",
        audience: clip(idea.audience || data.audience, 300),
        objective: clip(idea.objective || data.objective, 200),
        effort: ["low", "medium", "high"].includes(idea.effort) ? idea.effort : "medium",
        relevance: Math.min(Math.max(Number(idea.relevance) || 3, 1), 5),
        seasonal_note: clip(idea.seasonal_note, 200),
        status: "new",
        source: data.research_project_id ? "research" : "ai",
        created_by_id: user.id,
      })),
    );

    await finishUsage(db, usageId, { items: created.length, platform: data.platform ?? "" });
    await audit(db, user, data.workspace_id, "idea.generated", "ContentIdea", created[0]?.id ?? "", `${created.length} ideas`);
    await logActivity(db, user, data.workspace_id, {
      type: "idea",
      description: `${created.length} content idea${created.length === 1 ? "" : "s"} generated`,
      entityType: "ContentIdea",
      entityId: created[0]?.id ?? "",
      brandId: brand.id,
    });

    return { ideas: created, usage: { used: used + 1, limit: plan.generations } };
  });

export const createIdea = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), brand_id: z.string().max(60).optional(), ...ideaFields }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const membership = await membershipFor(db, context.user.id, data.workspace_id);
    assertCanWrite(membership);
    const { workspace_id, ...fields } = data;
    if (fields.brand_id) {
      const brand = await db.entities.Brand.get(fields.brand_id).catch(() => null);
      if (!brand || brand.workspace_id !== workspace_id) throw new Error("Brand not found in this workspace.");
    }
    const idea = await db.entities.ContentIdea.create({
      ...fields,
      workspace_id,
      status: "new",
      source: "manual",
      created_by_id: context.user.id,
    });
    await logActivity(db, context.user, workspace_id, {
      type: "idea",
      description: `Idea added manually: "${clip(idea.title, 90)}"`,
      entityType: "ContentIdea",
      entityId: idea.id,
      brandId: idea.brand_id ?? "",
    });
    return idea;
  });

export const updateIdea = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      workspace_id: z.string().min(1),
      id: z.string().min(1),
      // Partial by design: favouriting, archiving or a status change sends only that
      // field. Without .partial() the required title made every partial update fail.
      patch: z
        .object({
          ...ideaFields,
          status: z.enum(["new", "saved", "in_development", "converted", "archived"]).optional(),
          favourite: z.boolean().optional(),
        })
        .partial(),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const membership = await membershipFor(db, context.user.id, data.workspace_id);
    assertCanWrite(membership);
    const idea = await db.entities.ContentIdea.get(data.id);
    if (idea.workspace_id !== data.workspace_id) throw new Error("Idea not found in this workspace.");
    if (data.patch.status === "converted" && idea.status !== "converted") {
      throw new Error("An idea is marked as converted only when you generate a draft from it.");
    }
    if (data.patch.brand_id) {
      const brand = await db.entities.Brand.get(data.patch.brand_id).catch(() => null);
      if (!brand || brand.workspace_id !== data.workspace_id) throw new Error("Brand not found in this workspace.");
    }
    const updated = await db.entities.ContentIdea.update(idea.id, data.patch);
    if (data.patch.status && data.patch.status !== idea.status) {
      await logActivity(db, context.user, data.workspace_id, {
        type: "status",
        description: `Idea "${clip(idea.title, 80)}" moved to ${data.patch.status.replace(/_/g, " ")}`,
        entityType: "ContentIdea",
        entityId: idea.id,
        brandId: idea.brand_id ?? "",
      });
    }
    return updated;
  });

export const duplicateIdea = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const membership = await membershipFor(db, context.user.id, data.workspace_id);
    assertCanWrite(membership);
    const idea = await db.entities.ContentIdea.get(data.id);
    if (idea.workspace_id !== data.workspace_id) throw new Error("Idea not found in this workspace.");
    const copy = { ...idea };
    delete copy.id;
    delete copy.created_date;
    delete copy.updated_date;
    delete copy.created_by_id;
    return db.entities.ContentIdea.create({
      ...copy,
      title: `${idea.title} (copy)`.slice(0, 200),
      status: "new",
      converted_content_id: "",
      created_by_id: context.user.id,
    });
  });

export const deleteIdea = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const membership = await membershipFor(db, context.user.id, data.workspace_id);
    assertCanWrite(membership);
    const idea = await db.entities.ContentIdea.get(data.id);
    if (idea.workspace_id !== data.workspace_id) throw new Error("Idea not found in this workspace.");
    await db.entities.ContentIdea.delete(idea.id);
    return { success: true };
  });

export const convertIdeaToContent = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const user = context.user;
    const membership = await membershipFor(db, user.id, data.workspace_id);
    assertCanWrite(membership);

    const idea = await db.entities.ContentIdea.get(data.id);
    if (idea.workspace_id !== data.workspace_id) throw new Error("Idea not found in this workspace.");

    if (idea.converted_content_id) {
      const existing = await db.entities.ContentItem.get(idea.converted_content_id).catch(() => null);
      if (existing) {
        throw new Error(`This idea was already turned into the draft "${existing.title}". Open that draft instead of converting it twice.`);
      }
    }

    const linkedBrand = idea.brand_id ? await db.entities.Brand.get(idea.brand_id).catch(() => null) : null;
    const brand =
      linkedBrand && linkedBrand.workspace_id === data.workspace_id
        ? linkedBrand
        : (await all(db.entities.Brand, { workspace_id: data.workspace_id, status: "active" }, { limit: 1 }))[0];
    if (!brand) throw new Error("Create a brand profile before converting an idea into a draft.");

    // Concurrency guard: the idea is claimed with a conditional status update, so two
    // simultaneous conversions cannot both produce a draft.
    const claim = await db.entities.ContentIdea.updateMany(
      { id: idea.id, workspace_id: data.workspace_id, status: idea.status },
      { $set: { status: "in_development" } },
    );
    if (!claim?.updated) {
      throw new Error("This idea is already being converted. Open the draft instead of converting it twice.");
    }

    const { plan, used, usageId } = await guardAiRequest(db, user, data.workspace_id, {
      action: "ai_generation",
    });
    const platform = PLATFORM_IDS.includes(idea.platform) ? idea.platform : "instagram";
    const format = idea.format && idea.format.length < 40 ? idea.format : FORMAT_FOR_PLATFORM[platform];

    const created = await generateDrafts(context, db, {
      workspaceId: data.workspace_id,
      userId: user.id,
      brand,
      platform,
      format,
      language: brand.language || "en",
      tone: brand.tone_of_voice || "Friendly",
      objective: clip(idea.objective, 200),
      audience: clip(idea.audience, 300),
      count: 1,
      topic: [idea.title, clip(idea.angle, 400), clip(idea.description, 600)].filter(Boolean).join(". "),
      notes: `Idea hook: ${clip(idea.hook, 300)}`,
      campaignId: idea.campaign_id || "",
      status: "generated",
    }).catch(async (error) => {
      const ref = newRef();
      console.error(`ideas.convert failed ref=${ref}`, error?.message);
      await failUsage(db, usageId);
      await db.entities.ContentIdea.update(idea.id, { status: idea.status }).catch(() => null);
      throw new Error(`The draft could not be generated (ref ${ref}). Try again in a moment.`);
    });

    const item = created[0];
    await db.entities.ContentIdea.update(idea.id, {
      status: "converted",
      converted_content_id: item.id,
    });

    await finishUsage(db, usageId, { items: 1, platform });
    await audit(db, user, data.workspace_id, "idea.converted", "ContentIdea", idea.id, idea.title);
    await logActivity(db, user, data.workspace_id, {
      type: "idea",
      description: `Idea "${clip(idea.title, 80)}" turned into a draft`,
      entityType: "ContentItem",
      entityId: item.id,
      brandId: brand.id,
    });

    return { item, usage: { used: used + 1, limit: plan.generations } };
  });
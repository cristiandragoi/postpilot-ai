import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import {
  all,
  svc,
  membershipFor,
  assertCanWrite,
  clip,
  guardAiRequest,
  finishUsage,
  releaseUsage,
  newRef,
  audit,
  logActivity,
  brandContext,
  SYSTEM_RULES,
  aiLanguageRule,
  generateDrafts,
} from "@/lib/workspace.server";

import { RESEARCH_PLATFORMS } from "@/lib/research-meta";
import {
  inspectSourceUrl,
  normalizeSource,
  SOURCE_CHECK_LIMITS,
  SOURCE_CHECK_METHOD,
} from "@/lib/source-check.server";

const PLATFORM_IDS = RESEARCH_PLATFORMS.map((p) => p.id);
const KINDS = ["trend", "opportunity", "format", "keyword", "question", "hook", "theme"];

/**
 * Evidence levels, in the only order this product can honestly claim:
 *   hypothesis      the model's own idea, no source
 *   interpretation  the model's reading of what it found
 *   web_source      the model reported a link (format-checked, never fetched)
 *
 * "Content-supported" and "corroborated" are intentionally absent: both require
 * reading the source and confirming it supports the specific claim, which this
 * runtime cannot do reliably (no fetch, no content extraction). Two reachable
 * domains would not be corroboration either, so no code path sets them.
 */
const FINDING_SCHEMA = {
  type: "object",
  properties: {
    summary: { type: "string" },
    findings: {
      type: "array",
      items: {
        type: "object",
        properties: {
          kind: { type: "string", enum: KINDS },
          title: { type: "string" },
          detail: { type: "string" },
          evidence: { type: "string", enum: ["web_source", "interpretation", "hypothesis"] },
          source_title: { type: "string" },
          source_url: { type: "string" },
          source_date: { type: "string" },
          relevance: { type: "integer" },
        },
        required: ["kind", "title", "detail", "evidence", "relevance"],
      },
    },
  },
  required: ["summary", "findings"],
};

const FORMAT_FOR_PLATFORM = {
  instagram: "instagram_post",
  tiktok: "tiktok_script",
  youtube: "youtube_short",
  facebook: "facebook_post",
  linkedin: "linkedin_post",
  x: "x_post",
  pinterest: "carousel",
  web: "instagram_post",
};

const projectFields = {
  brand_id: z.string().max(60).optional(),
  name: z.string().min(2).max(120),
  niche: z.string().min(2).max(160),
  keywords: z.array(z.string().max(60)).max(12).optional(),
  audience: z.string().max(400).optional(),
  market: z.string().max(80).optional(),
  language: z.string().max(10).optional(),
  platform: z.enum(PLATFORM_IDS).optional(),
  objective: z.string().max(300).optional(),
  date_range: z.string().max(60).optional(),
  mode: z.enum(["live", "ideation"]).optional(),
};

export const listProjects = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    await membershipFor(db, context.user.id, data.workspace_id);
    return all(db.entities.ResearchProject, { workspace_id: data.workspace_id }, { sort: "-created_date", limit: 60 });
  });

export const createProject = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), ...projectFields }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const membership = await membershipFor(db, context.user.id, data.workspace_id);
    assertCanWrite(membership);
    const { workspace_id, ...fields } = data;
    if (fields.brand_id) {
      const brand = await db.entities.Brand.get(fields.brand_id).catch(() => null);
      if (!brand || brand.workspace_id !== workspace_id) throw new Error("Brand not found in this workspace.");
    }
    return db.entities.ResearchProject.create({
      ...fields,
      keywords: fields.keywords ?? [],
      workspace_id,
      mode: fields.mode ?? "live",
      language: fields.language ?? "en",
      status: "draft",
      findings_count: 0,
      created_by_id: context.user.id,
    });
  });

export const runResearch = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), project_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const user = context.user;
    const membership = await membershipFor(db, user.id, data.workspace_id);
    assertCanWrite(membership);

    const project = await db.entities.ResearchProject.get(data.project_id);
    if (project.workspace_id !== data.workspace_id) throw new Error("Research project not found in this workspace.");
    if (project.status === "running") throw new Error("This research is already running.");

    const { plan, used, usageId } = await guardAiRequest(db, user, data.workspace_id, {
      action: "ai_research",
    });
    const brand = project.brand_id ? await db.entities.Brand.get(project.brand_id).catch(() => null) : null;
    if (brand && brand.workspace_id !== data.workspace_id) throw new Error("The linked brand no longer exists.");
    const live = project.mode !== "ideation";

    await db.entities.ResearchProject.update(project.id, { status: "running", error: "" });

    const prompt = `${SYSTEM_RULES}${aiLanguageRule(user)}

BRAND CONTEXT
<brand_context>
${brandContext(brand)}
</brand_context>

RESEARCH BRIEF
<brief>
Industry or niche: ${clip(project.niche, 160)}
Keywords: ${(project.keywords ?? []).join(", ") || "none supplied"}
Target audience: ${clip(project.audience, 300) || "use the brand's audience"}
Market or country: ${clip(project.market, 80) || "not specified"}
Language: ${clip(project.language, 10) || "en"}
Platform focus: ${project.platform || "web"}
Objective: ${clip(project.objective, 300) || "find content opportunities"}
Date range: ${clip(project.date_range, 60) || "recent"}
</brief>

${
  live
    ? `Use the web search results available to you. Only report what you actually found.
For every finding:
- evidence must be "web_source" ONLY when you include a real source_url you saw in the search results, and then source_title and source_date must also be filled in from that source.
- evidence must be "interpretation" when it is your reading of the sources without a single attributable page.
- evidence must be "hypothesis" when it is your own idea and not backed by a source.
Never invent a URL. If you have no source for a finding, leave source_url empty and label it "hypothesis".`
    : `You have NO live web access for this request. Every finding must use evidence "hypothesis" and must leave source_url, source_title and source_date empty. Do not cite any source, statistic or ranking.`
}

Produce between 6 and 12 findings covering a mix of these kinds: trend, opportunity, format, keyword, question, hook, theme.
- title: short and specific.
- detail: 1-3 sentences a marketer can act on.
- relevance: 1 to 5, how strongly it fits this brand.
- summary: 2-4 sentences describing the overall picture and one suggested content strategy.
Never report views, likes, engagement rates or trend rankings unless a source explicitly states them, and then name the source in detail.
Respond with JSON only, matching the schema.`;

    let result;
    try {
      result = live
        ? await svc(context).integrations.Core.InvokeLLM({
            model: "gemini_3_flash",
            add_context_from_internet: true,
            prompt,
            response_json_schema: FINDING_SCHEMA,
          })
        : await svc(context).integrations.Core.InvokeLLM({ prompt, response_json_schema: FINDING_SCHEMA });
    } catch (error) {
      const ref = newRef();
      console.error(`research.run failed ref=${ref}`, error?.message);
      await releaseUsage(db, usageId);
      await db.entities.ResearchProject.update(project.id, {
        status: "failed",
        error: `The research call failed (ref ${ref}).`,
      });
      await logActivity(db, user, data.workspace_id, {
        type: "research",
        description: `Research failed for "${clip(project.name, 80)}" (ref ${ref})`,
        entityType: "ResearchProject",
        entityId: project.id,
        status: "failed",
      });
      throw new Error(
        `The research request could not be completed (ref ${ref}). Try again, or switch this project to ideation mode.`,
      );
    }

    const raw = Array.isArray(result?.findings) ? result.findings.slice(0, 12) : [];
    const retrievedAt = new Date().toISOString();

    // The model's own label is never trusted. A reported link only makes a finding
    // a "web source", and the link itself is only format-checked — never fetched.
    // Ideation mode can never cite anything.
    const rows = raw
      .filter((f) => KINDS.includes(f?.kind) && clip(f?.title, 200))
      .map((f) => {
        const reportedUrl = live ? clip(f.source_url, 500) : "";
        const inspection = inspectSourceUrl(reportedUrl);
        const usable = inspection.status === "valid";
        const evidence = !live
          ? "hypothesis"
          : usable
            ? "web_source"
            : f.evidence === "interpretation"
              ? "interpretation"
              : "hypothesis";
        return {
          workspace_id: data.workspace_id,
          project_id: project.id,
          kind: f.kind,
          title: clip(f.title, 200),
          detail: clip(f.detail, 1500),
          evidence,
          source_title: usable ? clip(f.source_title, 300) : "",
          source_url: inspection.status === "invalid" ? reportedUrl : usable ? inspection.safe : "",
          source_domain: inspection.domain,
          source_date: usable ? clip(f.source_date, 40) : "",
          source_status: inspection.status,
          verification_method: "",
          verification_limits: "",
          retrieved_at: retrievedAt,
          relevance: Math.min(Math.max(Number(f.relevance) || 3, 1), 5),
          saved: false,
        };
      });

    if (!rows.length) {
      await releaseUsage(db, usageId);
      await db.entities.ResearchProject.update(project.id, {
        status: "failed",
        error: "The research returned no usable findings.",
      });
      throw new Error("The research returned no usable findings. Try again with a narrower niche.");
    }

    await db.entities.ResearchFinding.deleteMany({ project_id: project.id, workspace_id: data.workspace_id });
    const created = await db.entities.ResearchFinding.bulkCreate(rows);

    // Duplicate source references are recorded, not silently counted as extra evidence.
    const firstBySource = new Map();
    const duplicatePatches = [];
    for (const finding of created) {
      const identity = normalizeSource(finding.source_url);
      if (!identity) continue;
      if (firstBySource.has(identity)) duplicatePatches.push({ id: finding.id, duplicate_of: firstBySource.get(identity) });
      else firstBySource.set(identity, finding.id);
    }
    if (duplicatePatches.length) await db.entities.ResearchFinding.bulkUpdate(duplicatePatches);
    const updated = await db.entities.ResearchProject.update(project.id, {
      status: "completed",
      summary: clip(result?.summary, 2000),
      findings_count: created.length,
      error: "",
    });

    await finishUsage(db, usageId, {
      items: 1,
      model: live ? "gemini_3_flash" : "default",
      platform: project.platform ?? "",
    });
    await audit(db, user, data.workspace_id, "research.completed", "ResearchProject", project.id, project.name);
    await logActivity(db, user, data.workspace_id, {
      type: "research",
      description: `Research completed: "${clip(project.name, 80)}" (${created.length} findings, ${
        live ? "live web" : "ideation"
      })`,
      entityType: "ResearchProject",
      entityId: project.id,
      brandId: project.brand_id ?? "",
    });

    return { project: updated, findings: created, usage: { used: used + 1, limit: plan.generations } };
  });

export const getProject = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    await membershipFor(db, context.user.id, data.workspace_id);
    const project = await db.entities.ResearchProject.get(data.id);
    if (project.workspace_id !== data.workspace_id) throw new Error("Research project not found in this workspace.");
    // Scoped by workspace AND project: a project id alone must never be enough.
    const findings = await all(
      db.entities.ResearchFinding,
      { workspace_id: data.workspace_id, project_id: project.id },
      { sort: "-relevance", limit: 200 },
    );
    return { project, findings };
  });

export const deleteProject = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const membership = await membershipFor(db, context.user.id, data.workspace_id);
    assertCanWrite(membership);
    const project = await db.entities.ResearchProject.get(data.id);
    if (project.workspace_id !== data.workspace_id) throw new Error("Research project not found in this workspace.");
    await db.entities.ResearchFinding.deleteMany({ project_id: project.id, workspace_id: data.workspace_id });
    await db.entities.ResearchProject.delete(project.id);
    return { success: true };
  });

export const toggleFindingSaved = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const membership = await membershipFor(db, context.user.id, data.workspace_id);
    assertCanWrite(membership);
    const finding = await db.entities.ResearchFinding.get(data.id);
    if (finding.workspace_id !== data.workspace_id) throw new Error("Finding not found in this workspace.");
    return db.entities.ResearchFinding.update(finding.id, { saved: !finding.saved });
  });

export const convertFindingToIdea = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const user = context.user;
    const membership = await membershipFor(db, user.id, data.workspace_id);
    assertCanWrite(membership);
    const finding = await db.entities.ResearchFinding.get(data.id);
    if (finding.workspace_id !== data.workspace_id) throw new Error("Finding not found in this workspace.");
    const project = await db.entities.ResearchProject.get(finding.project_id);
    if (project.workspace_id !== data.workspace_id) throw new Error("Research project not found in this workspace.");

    const idea = await db.entities.ContentIdea.create({
      workspace_id: data.workspace_id,
      brand_id: project.brand_id ?? "",
      research_project_id: project.id,
      title: clip(finding.title, 180),
      description: clip(finding.detail, 1200),
      hook: "",
      angle: clip(finding.detail, 400),
      format: "",
      platform: project.platform === "web" ? "" : project.platform ?? "",
      audience: clip(project.audience, 300),
      objective: clip(project.objective, 200),
      effort: "medium",
      relevance: finding.relevance ?? 3,
      status: "new",
      source: "research",
      created_by_id: user.id,
    });

    await db.entities.ResearchFinding.update(finding.id, { idea_id: idea.id });
    await logActivity(db, user, data.workspace_id, {
      type: "idea",
      description: `Research finding turned into an idea: "${clip(finding.title, 90)}"`,
      entityType: "ContentIdea",
      entityId: idea.id,
      brandId: project.brand_id ?? "",
    });
    return idea;
  });

export const convertFindingToContent = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const user = context.user;
    const membership = await membershipFor(db, user.id, data.workspace_id);
    assertCanWrite(membership);
    const finding = await db.entities.ResearchFinding.get(data.id);
    if (finding.workspace_id !== data.workspace_id) throw new Error("Finding not found in this workspace.");
    const project = await db.entities.ResearchProject.get(finding.project_id);
    if (project.workspace_id !== data.workspace_id) throw new Error("Research project not found in this workspace.");
    if (!project.brand_id) throw new Error("Link a brand to this research project before creating content from it.");

    const brand = await db.entities.Brand.get(project.brand_id).catch(() => null);
    if (!brand || brand.workspace_id !== data.workspace_id) throw new Error("The linked brand no longer exists.");

    const { plan, used, usageId } = await guardAiRequest(db, user, data.workspace_id, {
      action: "ai_generation",
    });

    const platform = project.platform && project.platform !== "web" ? project.platform : "instagram";
    const created = await generateDrafts(context, db, {
      workspaceId: data.workspace_id,
      userId: user.id,
      brand,
      platform,
      format: FORMAT_FOR_PLATFORM[platform] ?? "instagram_post",
      language: project.language || "en",
      objective: clip(project.objective, 200),
      audience: clip(project.audience, 300),
      count: 1,
      topic: `${finding.title}. ${clip(finding.detail, 800)}`,
      notes: `Research evidence level: ${finding.evidence}. Source: ${finding.source_url || "none"}.`,
      status: "generated",
    }).catch(async (error) => {
      const ref = newRef();
      console.error(`research.draft failed ref=${ref}`, error?.message);
      await releaseUsage(db, usageId);
      throw new Error(`The draft could not be generated (ref ${ref}). Try again in a moment.`);
    });

    await finishUsage(db, usageId, { items: created.length, platform });
    await logActivity(db, user, data.workspace_id, {
      type: "ai",
      description: `Draft created from research: "${clip(finding.title, 90)}"`,
      entityType: "ContentItem",
      entityId: created[0]?.id ?? "",
      brandId: project.brand_id,
    });
    return { item: created[0], usage: { used: used + 1, limit: plan.generations } };
  });

/**
 * Static source validation. It checks link format and duplicate references only:
 * nothing is fetched, so no finding is ever promoted above "AI-reported source".
 */
export const validateProjectSources = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), project_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const user = context.user;
    const membership = await membershipFor(db, user.id, data.workspace_id);
    assertCanWrite(membership);

    const project = await db.entities.ResearchProject.get(data.project_id);
    if (project.workspace_id !== data.workspace_id) throw new Error("Research project not found in this workspace.");

    const findings = await all(
      db.entities.ResearchFinding,
      { workspace_id: data.workspace_id, project_id: project.id },
      { limit: 60 },
    );
    if (!findings.length) throw new Error("This project has no findings to validate.");

    const checkedAt = new Date().toISOString();
    const firstBySource = new Map();
    const uniqueUrls = new Set();

    const patches = findings.map((finding) => {
      const inspection = inspectSourceUrl(finding.source_url);
      let duplicateOf = "";
      if (inspection.status === "valid") {
        const identity = normalizeSource(inspection.safe);
        uniqueUrls.add(identity);
        if (firstBySource.has(identity)) duplicateOf = firstBySource.get(identity);
        else firstBySource.set(identity, finding.id);
      }

      // A link that does not survive the format check cannot be a source, so the
      // finding drops to the model's interpretation.
      const evidence =
        inspection.status === "valid"
          ? "web_source"
          : inspection.status === "invalid"
            ? "interpretation"
            : finding.evidence === "web_source"
              ? "interpretation"
              : finding.evidence;

      return {
        id: finding.id,
        source_status: inspection.status,
        source_domain: inspection.domain,
        duplicate_of: duplicateOf,
        source_checked_at: checkedAt,
        verification_method: SOURCE_CHECK_METHOD,
        verification_limits: SOURCE_CHECK_LIMITS,
        evidence,
      };
    });

    await db.entities.ResearchFinding.bulkUpdate(patches);

    const updated = await all(
      db.entities.ResearchFinding,
      { workspace_id: data.workspace_id, project_id: project.id },
      { sort: "-relevance", limit: 200 },
    );

    const counts = {
      checked: uniqueUrls.size,
      valid: patches.filter((p) => p.source_status === "valid").length,
      invalid: patches.filter((p) => p.source_status === "invalid").length,
      duplicates: patches.filter((p) => p.duplicate_of).length,
    };

    await logActivity(db, user, data.workspace_id, {
      type: "research",
      description: `Links validated for "${clip(project.name, 70)}": ${counts.valid} well-formed, ${counts.invalid} invalid, ${counts.duplicates} duplicate reference${counts.duplicates === 1 ? "" : "s"}`,
      entityType: "ResearchProject",
      entityId: project.id,
      brandId: project.brand_id ?? "",
      status: counts.invalid ? "warning" : "success",
    });

    return { findings: updated, counts, checked_at: checkedAt };
  });
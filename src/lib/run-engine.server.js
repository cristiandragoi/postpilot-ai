import { PLATFORMS } from "@/lib/content-meta";
import { generateIdeaRows } from "@/lib/idea-engine.server";
import { all, clip, audit, logActivity, finishUsage, failUsage, releaseUsage, generateDrafts } from "@/lib/workspace.server";

/**
 * Server-only execution engine for Command Center plans.
 *
 * Every step is idempotent: the records it creates carry source_run_id +
 * source_step, so a resumed run recognises work it already did and never
 * creates a second campaign, idea set or draft. Progress is persisted after
 * every step (step_states) together with a heartbeat and a lease, which is what
 * makes an interrupted run recoverable instead of silently lost.
 */

export const PLATFORM_IDS = PLATFORMS.map((p) => p.id);
export const FORMAT_IDS = [
  "instagram_post",
  "instagram_reel",
  "facebook_post",
  "tiktok_script",
  "youtube_short",
  "youtube_description",
  "linkedin_post",
  "x_post",
  "carousel",
  "ad",
  "educational",
  "storytelling",
];
export const LANGUAGES = ["en", "de", "fr", "es", "it", "nl", "pt"];
export const TONES = ["Professional", "Friendly", "Bold", "Witty", "Warm", "Authoritative", "Playful", "Inspirational"];
export const LENGTHS = ["short", "medium", "long"];

export const READ_ACTIONS = ["brand_profile", "list_campaigns", "list_drafts", "list_calendar"];
export const WRITE_ACTIONS = ["create_campaign", "create_ideas", "generate_content"];
export const ACTION_TYPES = [...READ_ACTIONS, ...WRITE_ACTIONS];
// Only these two call the model, so only these two reserve an allowance slot.
export const AI_STEP_TYPES = ["create_ideas", "generate_content"];

export const ACTION_LABEL = {
  brand_profile: "Read brand profile",
  list_campaigns: "Read campaigns",
  list_drafts: "Read drafts",
  list_calendar: "Read calendar",
  create_campaign: "Create campaign",
  create_ideas: "Create content ideas",
  generate_content: "Generate drafts",
};

export const LEASE_MS = 3 * 60 * 1000;

export const isRead = (step) => READ_ACTIONS.includes(step?.type);

export async function resolveBrand(db, workspaceId, brandId) {
  if (brandId) {
    const brand = await db.entities.Brand.get(brandId).catch(() => null);
    if (brand && brand.workspace_id === workspaceId) return brand;
  }
  const rows = await all(db.entities.Brand, { workspace_id: workspaceId, status: "active" }, { limit: 1 });
  return rows[0] ?? null;
}

export function stepStatesFromSteps(steps) {
  return steps.map((step, index) => ({
    index,
    type: step.type,
    label: clip(step.label, 160) || ACTION_LABEL[step.type] || step.type,
    status: "pending",
    started_at: "",
    completed_at: "",
    message: "",
    links: [],
    entity_id: "",
    campaign_id: "",
    result: null,
  }));
}

export async function saveRunProgress(db, runId, states, extra = {}) {
  const now = new Date();
  await db.entities.AiRun.update(runId, {
    step_states: JSON.stringify(states),
    heartbeat_at: now.toISOString(),
    lease_expires_at: new Date(now.getTime() + LEASE_MS).toISOString(),
    ...extra,
  }).catch(() => null);
}

/** Records already produced by this plan step, if any. */
async function outputsOfStep(db, entity, workspaceId, runId, stepIndex) {
  if (!runId) return [];
  return all(
    entity,
    { workspace_id: workspaceId, source_run_id: runId, source_step: stepIndex },
    { limit: 10 },
  );
}

async function runStep({ db, context, user, workspaceId, brand, campaignId, step, stepIndex, runId, usageId }) {
  const type = step?.type;
  if (!ACTION_TYPES.includes(type)) throw new Error(`Unsupported action: ${String(type).slice(0, 40)}`);

  if (type === "brand_profile") {
    const target = await resolveBrand(db, workspaceId, brand?.id);
    if (!target) throw new Error("No brand profile exists in this workspace yet.");
    return {
      message: `Brand profile for ${target.name}: ${clip(target.description, 240) || "no description yet"}. Tone: ${
        clip(target.tone_of_voice, 80) || "not set"
      }. Audience: ${clip(target.target_audience, 160) || "not set"}.`,
      links: [{ label: "Open brand profiles", to: "/brands" }],
    };
  }

  if (type === "list_campaigns") {
    const rows = await all(db.entities.Campaign, { workspace_id: workspaceId }, { sort: "-created_date", limit: 20 });
    return {
      message: rows.length
        ? `${rows.length} campaign${rows.length === 1 ? "" : "s"}: ${rows
            .slice(0, 6)
            .map((c) => `${c.name} (${c.status})`)
            .join(", ")}${rows.length > 6 ? ", …" : ""}.`
        : "There are no campaigns in this workspace yet.",
      links: [{ label: "Open campaigns", to: "/campaigns" }],
    };
  }

  if (type === "list_drafts") {
    const rows = await all(
      db.entities.ContentItem,
      { workspace_id: workspaceId, status: { $in: ["idea", "draft", "generated", "review_required"] } },
      { sort: "-created_date", limit: 20 },
    );
    return {
      message: rows.length
        ? `${rows.length} item${rows.length === 1 ? "" : "s"} not scheduled yet: ${rows
            .slice(0, 5)
            .map((r) => r.title)
            .join(", ")}${rows.length > 5 ? ", …" : ""}.`
        : "Nothing is waiting in the drafts folder.",
      links: [{ label: "Open drafts", to: "/drafts" }],
    };
  }

  if (type === "list_calendar") {
    const rows = await all(
      db.entities.ContentItem,
      { workspace_id: workspaceId, status: { $in: ["scheduled", "approved"] } },
      { sort: "scheduled_for", limit: 20 },
    );
    return {
      message: rows.length
        ? `${rows.length} scheduled entr${rows.length === 1 ? "y" : "ies"}. Next up: ${rows
            .slice(0, 3)
            .map((r) => `${r.title} (${(r.scheduled_for || "").slice(0, 10)})`)
            .join(", ")}.`
        : "The calendar is empty.",
      links: [{ label: "Open calendar", to: "/calendar" }],
    };
  }

  if (type === "create_campaign") {
    const existing = await outputsOfStep(db, db.entities.Campaign, workspaceId, runId, stepIndex);
    if (existing.length) {
      return {
        message: `Campaign "${existing[0].name}" was already created by this plan.`,
        links: [{ label: "Open campaigns", to: "/campaigns" }],
        campaignId: existing[0].id,
        entityId: existing[0].id,
        reused: true,
      };
    }

    const name = clip(step.campaign_name, 120) || clip(step.label, 120) || "Untitled campaign";
    const campaign = await db.entities.Campaign.create({
      workspace_id: workspaceId,
      name,
      objective: clip(step.campaign_objective || step.objective, 300),
      description: clip(step.topic, 600),
      status: "planned",
      source_run_id: runId || "",
      ...(Number.isFinite(Number(stepIndex)) ? { source_step: Number(stepIndex) } : {}),
      created_by_id: user.id,
    });
    await audit(db, user, workspaceId, "campaign.created", "Campaign", campaign.id, campaign.name);
    return {
      message: `Campaign "${campaign.name}" created as planned.`,
      links: [{ label: "Open campaigns", to: "/campaigns" }],
      campaignId: campaign.id,
      entityId: campaign.id,
    };
  }

  if (type === "create_ideas") {
    const existing = await outputsOfStep(db, db.entities.ContentIdea, workspaceId, runId, stepIndex);
    if (existing.length) {
      return {
        message: `${existing.length} idea${existing.length === 1 ? "" : "s"} were already created by this plan.`,
        links: [{ label: "Open content ideas", to: "/ideas" }],
        entityId: existing[0].id,
        reused: true,
      };
    }

    const count = Math.min(Math.max(Number(step.count) || 5, 1), 10);
    const targetBrand = await resolveBrand(db, workspaceId, brand?.id);
    if (!targetBrand) throw new Error("Create a brand profile before generating ideas.");
    const ideas = await generateIdeaRows(context, {
      brand: targetBrand,
      count,
      platform: PLATFORM_IDS.includes(step.platform) ? step.platform : "",
      objective: clip(step.objective, 200),
      audience: clip(step.audience, 300),
      topic: clip(step.topic, 400),
    });
    const created = await db.entities.ContentIdea.bulkCreate(
      ideas.map((idea) => ({
        workspace_id: workspaceId,
        brand_id: targetBrand.id,
        campaign_id: campaignId || "",
        title: clip(idea.title, 180) || "Untitled idea",
        description: clip(idea.description, 1200),
        hook: clip(idea.hook, 400),
        angle: clip(idea.angle, 600),
        format: clip(idea.format, 60),
        platform: PLATFORM_IDS.includes(idea.platform) ? idea.platform : step.platform || "",
        audience: clip(idea.audience || step.audience, 300),
        objective: clip(idea.objective || step.objective, 200),
        effort: ["low", "medium", "high"].includes(idea.effort) ? idea.effort : "medium",
        relevance: Math.min(Math.max(Number(idea.relevance) || 3, 1), 5),
        seasonal_note: clip(idea.seasonal_note, 200),
        status: "new",
        source: "ai",
        source_run_id: runId || "",
        ...(Number.isFinite(Number(stepIndex)) ? { source_step: Number(stepIndex) } : {}),
        created_by_id: user.id,
      })),
    );
    if (usageId) await finishUsage(db, usageId, { items: created.length });
    await logActivity(db, user, workspaceId, {
      type: "idea",
      description: `${created.length} content idea${created.length === 1 ? "" : "s"} generated by the Command Center`,
      entityType: "ContentIdea",
      entityId: created[0]?.id ?? "",
      brandId: targetBrand.id,
    });
    return {
      message: `${created.length} content idea${created.length === 1 ? "" : "s"} saved to the Ideas board.`,
      links: [{ label: "Open content ideas", to: "/ideas" }],
      entityId: created[0]?.id ?? "",
    };
  }

  if (type === "generate_content") {
    const existing = await outputsOfStep(db, db.entities.ContentItem, workspaceId, runId, stepIndex);
    if (existing.length) {
      return {
        message: `${existing.length} draft${existing.length === 1 ? "" : "s"} were already created by this plan.`,
        links: existing.slice(0, 3).map((item) => ({ label: item.title, to: `/content/${item.id}` })),
        entityId: existing[0].id,
        reused: true,
      };
    }

    const count = Math.min(Math.max(Number(step.count) || 1, 1), 3);
    const platform = PLATFORM_IDS.includes(step.platform) ? step.platform : "instagram";
    const format = FORMAT_IDS.includes(step.format) ? step.format : "instagram_post";
    const targetBrand = await resolveBrand(db, workspaceId, brand?.id);
    if (!targetBrand) throw new Error("Create a brand profile before generating drafts.");

    let scheduleFrom = null;
    if (Number.isFinite(Number(step.start_day_offset))) {
      const offset = Math.min(Math.max(Number(step.start_day_offset), 0), 120);
      scheduleFrom = new Date(Date.now() + offset * 86400000).toISOString();
    }

    const created = await generateDrafts(context, db, {
      workspaceId,
      userId: user.id,
      brand: targetBrand,
      platform,
      format,
      language: LANGUAGES.includes(step.language) ? step.language : "en",
      tone: TONES.includes(step.tone) ? step.tone : "Friendly",
      length: LENGTHS.includes(step.length) ? step.length : "medium",
      objective: clip(step.objective, 200),
      audience: clip(step.audience, 300),
      count,
      topic: clip(step.topic, 600),
      campaignId: campaignId || "",
      status: "generated",
      scheduleFrom,
      intervalDays: Math.min(Math.max(Number(step.interval_days) || 1, 1), 14),
      sourceRunId: runId || "",
      sourceStep: Number.isFinite(Number(stepIndex)) ? Number(stepIndex) : null,
    });

    if (usageId) await finishUsage(db, usageId, { items: created.length, platform });
    await logActivity(db, user, workspaceId, {
      type: "ai",
      description: `${created.length} draft${created.length === 1 ? "" : "s"} generated by the Command Center`,
      entityType: "ContentItem",
      entityId: created[0]?.id ?? "",
      brandId: targetBrand.id,
    });
    return {
      message: `${created.length} draft${created.length === 1 ? "" : "s"} created${
        scheduleFrom ? " and placed on the calendar" : " in the drafts folder"
      }.`,
      links: created.slice(0, 3).map((item) => ({ label: item.title, to: `/content/${item.id}` })),
      entityId: created[0]?.id ?? "",
    };
  }

  throw new Error(`Unsupported action: ${String(type).slice(0, 40)}`);
}

/**
 * Runs the steps that are not completed yet, persisting progress after each one.
 * A completed step is never repeated, and a step whose outputs already exist in
 * the database is treated as done instead of calling the model again.
 */
export async function executeSteps({ db, context, user, workspaceId, brand, steps, usageIds = [], runId, states }) {
  const results = [];
  let campaignId = states.find((state) => state.campaign_id)?.campaign_id || "";

  for (let index = 0; index < steps.length; index += 1) {
    const step = steps[index];
    const state = states[index];

    if (state.status === "completed" && state.result) {
      results.push(state.result);
      campaignId = state.campaign_id || campaignId;
      continue;
    }

    const usageId = AI_STEP_TYPES.includes(step.type) ? usageIds.shift() : null;
    state.status = "running";
    state.started_at = new Date().toISOString();
    await saveRunProgress(db, runId, states);

    try {
      const result = await runStep({
        db,
        context,
        user,
        workspaceId,
        brand,
        campaignId,
        step,
        stepIndex: index,
        runId,
        usageId,
      });
      // Nothing was generated, so the freshly reserved slot is handed back.
      if (result.reused && usageId) await releaseUsage(db, usageId);
      if (result.campaignId) campaignId = result.campaignId;

      const payload = {
        label: state.label,
        type: step.type,
        ok: true,
        message: result.message,
        links: result.links ?? [],
      };
      state.status = "completed";
      state.completed_at = new Date().toISOString();
      state.message = result.message;
      state.links = result.links ?? [];
      state.entity_id = result.entityId ?? "";
      state.campaign_id = result.campaignId ?? "";
      state.result = payload;
      results.push(payload);
    } catch (error) {
      if (usageId) await failUsage(db, usageId);
      const payload = {
        label: state.label,
        type: step.type,
        ok: false,
        message: clip(error?.message, 300) || "This step failed.",
        links: [],
      };
      state.status = "failed";
      state.completed_at = new Date().toISOString();
      state.message = payload.message;
      state.result = payload;
      results.push(payload);
    }

    await saveRunProgress(db, runId, states);
  }

  return results;
}
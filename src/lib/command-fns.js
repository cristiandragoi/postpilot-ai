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
} from "@/lib/workspace.server";
import {
  ACTION_LABEL,
  ACTION_TYPES,
  AI_STEP_TYPES,
  LEASE_MS,
  PLATFORM_IDS,
  executeSteps,
  isRead,
  resolveBrand,
  stepStatesFromSteps,
} from "@/lib/run-engine.server";

/* --------------------------------------------------------------- vocabulary */

const STEP_SCHEMA = {
  type: "object",
  properties: {
    type: { type: "string", enum: ACTION_TYPES },
    label: { type: "string" },
    platform: { type: "string", enum: PLATFORM_IDS },
    format: { type: "string" },
    language: { type: "string" },
    tone: { type: "string" },
    length: { type: "string" },
    topic: { type: "string" },
    audience: { type: "string" },
    objective: { type: "string" },
    campaign_name: { type: "string" },
    campaign_objective: { type: "string" },
    count: { type: "integer" },
    start_day_offset: { type: "integer" },
    interval_days: { type: "integer" },
  },
  required: ["type", "label"],
};

const PLAN_SCHEMA = {
  type: "object",
  properties: {
    reply: { type: "string" },
    plan: {
      type: "object",
      properties: {
        title: { type: "string" },
        summary: { type: "string" },
        actions: { type: "array", items: STEP_SCHEMA },
      },
      required: ["title", "summary", "actions"],
    },
  },
  required: ["reply", "plan"],
};

/* ---------------------------------------------------------------- utilities */

function todayISO(timezone) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timezone || "UTC" }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function safeJson(value, fallback) {
  if (!value) return fallback;
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

const parseRun = (run) => {
  if (!run) return null;
  const leaseExpired = !run.lease_expires_at || new Date(run.lease_expires_at).getTime() < Date.now();
  return {
    ...run,
    steps: safeJson(run.steps, []),
    results: safeJson(run.results, []),
    step_states: safeJson(run.step_states, []),
    lease_expired: run.status === "running" ? leaseExpired : false,
  };
};

const RECOVERABLE = ["running", "recovery_required", "partially_completed"];

/* ------------------------------------------------------------ conversations */

export const listConversations = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    await membershipFor(db, context.user.id, data.workspace_id);
    return all(
      db.entities.AiConversation,
      { workspace_id: data.workspace_id, status: "active" },
      { sort: "-last_message_at", limit: 50 },
    );
  });

export const createConversation = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), title: z.string().max(120).optional(), brand_id: z.string().max(60).optional() }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const membership = await membershipFor(db, context.user.id, data.workspace_id);
    assertCanWrite(membership);
    return db.entities.AiConversation.create({
      workspace_id: data.workspace_id,
      title: data.title?.trim() || "New conversation",
      brand_id: data.brand_id || "",
      message_count: 0,
      last_message_at: new Date().toISOString(),
      status: "active",
      created_by_id: context.user.id,
    });
  });

export const getConversation = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    await membershipFor(db, context.user.id, data.workspace_id);
    const conversation = await db.entities.AiConversation.get(data.id);
    if (conversation.workspace_id !== data.workspace_id) throw new Error("Conversation not found in this workspace.");
    const [messages, runs] = await Promise.all([
      all(db.entities.AiMessage, { conversation_id: data.id, workspace_id: data.workspace_id }, { sort: "created_date", limit: 200 }),
      all(db.entities.AiRun, { conversation_id: data.id, workspace_id: data.workspace_id }, { sort: "created_date", limit: 50 }),
    ]);
    const runsById = Object.fromEntries(runs.map((r) => [r.id, parseRun(r)]));
    return {
      conversation,
      messages: messages.map((m) => ({ ...m, run: m.run_id ? runsById[m.run_id] ?? null : null })),
    };
  });

export const renameConversation = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), id: z.string().min(1), title: z.string().min(1).max(120) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const membership = await membershipFor(db, context.user.id, data.workspace_id);
    assertCanWrite(membership);
    const conversation = await db.entities.AiConversation.get(data.id);
    if (conversation.workspace_id !== data.workspace_id) throw new Error("Conversation not found in this workspace.");
    return db.entities.AiConversation.update(data.id, { title: data.title.trim() });
  });

export const deleteConversation = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const membership = await membershipFor(db, context.user.id, data.workspace_id);
    assertCanWrite(membership);
    const conversation = await db.entities.AiConversation.get(data.id);
    if (conversation.workspace_id !== data.workspace_id) throw new Error("Conversation not found in this workspace.");
    await db.entities.AiMessage.deleteMany({ conversation_id: data.id, workspace_id: data.workspace_id });
    await db.entities.AiRun.deleteMany({ conversation_id: data.id, workspace_id: data.workspace_id });
    await db.entities.AiConversation.delete(data.id);
    return { success: true };
  });

/* --------------------------------------------------------------- send + run */

export const sendCommand = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      workspace_id: z.string().min(1),
      conversation_id: z.string().max(60).optional(),
      brand_id: z.string().max(60).optional(),
      message: z.string().min(2).max(2000),
      request_id: z.string().max(80).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const user = context.user;
    const membership = await membershipFor(db, user.id, data.workspace_id);
    assertCanWrite(membership);

    const { plan, used, usageId } = await guardAiRequest(db, user, data.workspace_id, {
      action: "ai_command",
      requestId: data.request_id,
    });
    const workspace = await db.entities.Workspace.get(data.workspace_id);
    const brand = await resolveBrand(db, data.workspace_id, data.brand_id);

    let conversation;
    if (data.conversation_id) {
      conversation = await db.entities.AiConversation.get(data.conversation_id);
      if (conversation.workspace_id !== data.workspace_id) throw new Error("Conversation not found in this workspace.");
    } else {
      conversation = await db.entities.AiConversation.create({
        workspace_id: data.workspace_id,
        title: clip(data.message, 70),
        brand_id: brand?.id ?? "",
        message_count: 0,
        last_message_at: new Date().toISOString(),
        status: "active",
        created_by_id: user.id,
      });
    }

    const history = await all(db.entities.AiMessage, { conversation_id: conversation.id }, { sort: "-created_date", limit: 8 });
    const historyText = history
      .reverse()
      .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${clip(m.content, 500)}`)
      .join("\n");

    const [campaigns, drafts, scheduled] = await Promise.all([
      all(db.entities.Campaign, { workspace_id: data.workspace_id }, { sort: "-created_date", limit: 10 }),
      db.entities.ContentItem.count({
        workspace_id: data.workspace_id,
        status: { $in: ["idea", "draft", "generated", "review_required"] },
      }),
      db.entities.ContentItem.count({ workspace_id: data.workspace_id, status: { $in: ["scheduled", "approved"] } }),
    ]);

    const prompt = `${SYSTEM_RULES}${aiLanguageRule(user)}

WORKSPACE CONTEXT
<workspace_context>
Workspace: ${clip(workspace.name, 80)} (${plan.name} plan)
Today: ${todayISO(workspace.timezone)}
Brands: ${(await all(db.entities.Brand, { workspace_id: data.workspace_id, status: "active" }, { limit: 10 }))
      .map((b) => b.name)
      .join(", ") || "none yet"}
Campaigns: ${campaigns.map((c) => `${c.name} (${c.status})`).join(", ") || "none yet"}
Drafts not scheduled: ${drafts}
Scheduled entries: ${scheduled}
AI actions used this month: ${used} of ${plan.generations}
</workspace_context>

SELECTED BRAND
<brand_context>
${brandContext(brand)}
</brand_context>

CONVERSATION SO FAR
<conversation>
${historyText || "(this is the first message)"}
</conversation>

REQUEST
<request>
${clip(data.message, 2000)}
</request>

You are the PostPilot AI Command Center. Decide whether the request needs actions inside this workspace.
Available actions (use only these, never invent others):
- brand_profile: read the selected brand profile.
- list_campaigns: list existing campaigns.
- list_drafts: list content that is not scheduled yet.
- list_calendar: list scheduled entries.
- create_campaign: create a campaign. Set campaign_name and optionally campaign_objective.
- create_ideas: generate and save content ideas. Set count (1-10), optionally platform, objective, audience, topic.
- generate_content: generate ready drafts. Set count (1-3), platform, format, optionally topic, objective, audience, language, tone, length, start_day_offset (days from today, 0 = today) and interval_days.

Rules:
- Use at most 6 actions, and only when the request genuinely needs them.
- A question that needs no change: return an empty actions array and answer in reply.
- Everything that creates or changes data must be summarised in plan.summary in plain language, because the user confirms it before it runs.
- You cannot publish to social networks. If asked, say so in reply and do not invent an action.
- reply must answer the user directly, in the language of the request. Keep it under 120 words.
- Respond with JSON only.`;

    let result;
    try {
      result = await svc(context).integrations.Core.InvokeLLM({ prompt, response_json_schema: PLAN_SCHEMA });
    } catch (error) {
      // The provider's own text can name internal services, so it stays out of the
      // feed and out of the message the user sees. A correlation id ties them together.
      const ref = newRef();
      console.error(`command.send failed ref=${ref}`, error?.message);
      await releaseUsage(db, usageId);
      await logActivity(db, user, data.workspace_id, {
        type: "command",
        description: `A Command Center request failed (ref ${ref})`,
        status: "failed",
      });
      throw new Error(`The AI service could not answer that request (ref ${ref}). Try again in a moment.`);
    }

    const reply = clip(result?.reply, 4000) || "I could not produce an answer for that request.";
    const rawSteps = Array.isArray(result?.plan?.actions) ? result.plan.actions.slice(0, 6) : [];
    const steps = rawSteps.filter((s) => ACTION_TYPES.includes(s?.type));

    const userMessage = await db.entities.AiMessage.create({
      workspace_id: data.workspace_id,
      conversation_id: conversation.id,
      role: "user",
      content: clip(data.message, 2000),
      kind: "text",
      created_by_id: user.id,
    });

    let run = null;
    let assistantMessage;

    if (steps.length) {
      const hasWrites = steps.some((s) => !isRead(s));
      const states = stepStatesFromSteps(steps);
      const now = new Date();

      run = await db.entities.AiRun.create({
        workspace_id: data.workspace_id,
        conversation_id: conversation.id,
        // The plan is bound to the brand it was generated for, so execution cannot
        // silently switch to a different brand profile.
        brand_id: brand?.id ?? "",
        plan_title: clip(result.plan?.title, 140) || "Proposed plan",
        plan_summary: clip(result.plan?.summary, 900),
        steps: JSON.stringify(steps),
        results: "[]",
        step_states: JSON.stringify(states),
        status: hasWrites ? "proposed" : "running",
        idempotency_key: `${conversation.id}:${userMessage.id}`,
        request_id: data.request_id ?? "",
        correlation_id: newRef(),
        attempt_count: hasWrites ? 0 : 1,
        started_at: hasWrites ? "" : now.toISOString(),
        heartbeat_at: hasWrites ? "" : now.toISOString(),
        lease_expires_at: hasWrites ? "" : new Date(now.getTime() + LEASE_MS).toISOString(),
        created_by_id: user.id,
      });

      if (!hasWrites) {
        const results = await executeSteps({
          db,
          context,
          user,
          workspaceId: data.workspace_id,
          brand,
          steps,
          runId: run.id,
          states,
        });
        const ok = results.every((r) => r.ok);
        run = await db.entities.AiRun.update(run.id, {
          status: ok ? "completed" : "failed",
          results: JSON.stringify(results),
          executed_by: user.id,
          completed_at: new Date().toISOString(),
          lease_expires_at: "",
          error: ok ? "" : results.find((r) => !r.ok)?.message ?? "A step failed.",
        });
      }

      assistantMessage = await db.entities.AiMessage.create({
        workspace_id: data.workspace_id,
        conversation_id: conversation.id,
        role: "assistant",
        content: reply,
        kind: hasWrites ? "plan" : "result",
        run_id: run.id,
        created_by_id: user.id,
      });
    } else {
      assistantMessage = await db.entities.AiMessage.create({
        workspace_id: data.workspace_id,
        conversation_id: conversation.id,
        role: "assistant",
        content: reply,
        kind: "text",
        created_by_id: user.id,
      });
    }

    const count = await db.entities.AiMessage.count({ conversation_id: conversation.id });
    conversation = await db.entities.AiConversation.update(conversation.id, {
      message_count: count,
      last_message_at: new Date().toISOString(),
      brand_id: brand?.id ?? conversation.brand_id ?? "",
    });

    await finishUsage(db, usageId, { items: 1 });
    await audit(db, user, data.workspace_id, "command.sent", "AiConversation", conversation.id, clip(data.message, 160));
    await logActivity(db, user, data.workspace_id, {
      type: "command",
      description: steps.length
        ? `Command Center proposed a ${steps.length}-step plan`
        : "Command Center answered a question",
      entityType: "AiConversation",
      entityId: conversation.id,
      brandId: brand?.id ?? "",
    });

    return {
      conversation,
      userMessage,
      assistantMessage,
      run: parseRun(run),
      usage: { used: used + 1, limit: plan.generations },
    };
  });

export const executeRun = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), run_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const user = context.user;
    const membership = await membershipFor(db, user.id, data.workspace_id);
    assertCanWrite(membership);

    const run = await db.entities.AiRun.get(data.run_id);
    if (run.workspace_id !== data.workspace_id) throw new Error("Plan not found in this workspace.");
    if (run.status !== "proposed") {
      throw new Error(
        run.status === "cancelled"
          ? "This plan was cancelled. Ask the Command Center for a new one."
          : "This plan has already been run. Ask for a new plan instead of running it twice.",
      );
    }

    // Compare-and-set claim: only the request that moves proposed -> running may
    // execute. The filter is applied by the database, so a second concurrent
    // confirmation gets updated = 0 and stops before touching any workspace data.
    const token = newRef();
    const now = new Date();
    const steps = safeJson(run.steps, [])
      .filter((step) => step && ACTION_TYPES.includes(step.type))
      .slice(0, 6)
      .map((step) => ({ ...step, label: clip(step.label, 160) || ACTION_LABEL[step.type] }));
    if (!steps.length) {
      await db.entities.AiRun.update(run.id, { status: "failed", error: "This plan has no valid actions." });
      throw new Error("This plan has no valid actions to run.");
    }

    const states = stepStatesFromSteps(steps);
    const claim = await db.entities.AiRun.updateMany(
      { id: data.run_id, workspace_id: data.workspace_id, status: "proposed" },
      {
        $set: {
          status: "running",
          executed_by: user.id,
          claim_token: token,
          started_at: now.toISOString(),
          heartbeat_at: now.toISOString(),
          lease_expires_at: new Date(now.getTime() + LEASE_MS).toISOString(),
          step_states: JSON.stringify(states),
          attempt_count: 1,
          error: "",
        },
      },
    );
    if (!claim?.updated) {
      throw new Error("This plan is already running or has already been run. Ask for a new plan instead.");
    }

    const claimed = await db.entities.AiRun.get(data.run_id);
    if (claimed.claim_token !== token) {
      throw new Error("Another request took over this plan. Ask for a new plan instead.");
    }

    // Bound to the brand the plan was generated for, not to whatever brand sorts first now.
    const brand = await resolveBrand(db, data.workspace_id, claimed.brand_id);

    // Reserve one allowance slot per model-calling step before anything runs.
    const reserved = [];
    const usageIds = [];
    try {
      for (const step of steps) {
        if (!AI_STEP_TYPES.includes(step.type)) continue;
        const slot = await guardAiRequest(db, user, data.workspace_id, {
          action: step.type === "create_ideas" ? "ai_ideas" : "ai_generation",
        });
        reserved.push(slot.usageId);
        usageIds.push(slot.usageId);
      }
    } catch (error) {
      for (const usageId of reserved) await releaseUsage(db, usageId);
      await db.entities.AiRun.update(claimed.id, { status: "failed", error: clip(error?.message, 400) });
      throw error;
    }

    let results;
    try {
      results = await executeSteps({
        db,
        context,
        user,
        workspaceId: data.workspace_id,
        brand,
        steps,
        usageIds,
        runId: claimed.id,
        states,
      });
    } catch (error) {
      for (const usageId of reserved) await releaseUsage(db, usageId);
      await db.entities.AiRun.update(claimed.id, {
        status: "failed",
        error: clip(error?.message, 400),
        completed_at: new Date().toISOString(),
        lease_expires_at: "",
      });
      await logActivity(db, user, data.workspace_id, {
        type: "command",
        description: `Command Center plan failed: ${clip(error?.message, 160)}`,
        status: "failed",
      });
      throw error;
    }

    // No slot may stay reserved: anything a step never finalised is closed here,
    // so an unexpected throw can never burn a workspace's allowance silently.
    for (const usageId of reserved) await releaseUsage(db, usageId);

    const okCount = results.filter((r) => r.ok).length;
    const status = okCount === results.length ? "completed" : okCount === 0 ? "failed" : "partially_completed";
    const updated = await db.entities.AiRun.update(run.id, {
      status,
      results: JSON.stringify(results),
      completed_at: new Date().toISOString(),
      lease_expires_at: "",
      error: status === "completed" ? "" : results.find((r) => !r.ok)?.message ?? "A step failed.",
    });

    const summary = results.map((r) => `${r.ok ? "✓" : "✕"} ${r.label}: ${r.message}`).join("\n");
    const message = await db.entities.AiMessage.create({
      workspace_id: data.workspace_id,
      conversation_id: run.conversation_id,
      role: "assistant",
      content: summary.slice(0, 4000),
      kind: status === "completed" ? "result" : "error",
      run_id: run.id,
      created_by_id: user.id,
    });

    await audit(db, user, data.workspace_id, "command.executed", "AiRun", run.id, run.plan_title);
    await logActivity(db, user, data.workspace_id, {
      type: "command",
      description:
        status === "completed"
          ? `Command Center ran "${clip(run.plan_title, 100)}" (${results.length} step${results.length === 1 ? "" : "s"})`
          : `Command Center plan "${clip(run.plan_title, 100)}" finished ${status.replace(/_/g, " ")} (${okCount} of ${results.length} steps)`,
      entityType: "AiRun",
      entityId: run.id,
      status: status === "completed" ? "success" : status === "failed" ? "failed" : "warning",
    });

    return { run: parseRun(updated), message };
  });

/**
 * Resumes an interrupted run.
 *
 * Completed steps are never repeated. A step that was still running when the
 * process died is potentially already done, so it is not retried silently: the
 * first call reports it and the caller must ask for the retry explicitly. Every
 * mutating step is keyed to the run and step index, so even an explicit retry
 * cannot create a second campaign, idea set or draft.
 */
export const recoverRun = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      workspace_id: z.string().min(1),
      run_id: z.string().min(1),
      retry_uncertain: z.boolean().optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const user = context.user;
    const membership = await membershipFor(db, user.id, data.workspace_id);
    assertCanWrite(membership);

    const run = await db.entities.AiRun.get(data.run_id);
    if (run.workspace_id !== data.workspace_id) throw new Error("Plan not found in this workspace.");
    if (!RECOVERABLE.includes(run.status)) {
      throw new Error("Only an interrupted plan can be recovered. This one already finished or was cancelled.");
    }

    const leaseActive =
      run.status === "running" && run.lease_expires_at && new Date(run.lease_expires_at).getTime() > Date.now();
    if (leaseActive) throw new Error("This plan is still running. Wait for it to finish before recovering it.");

    const steps = safeJson(run.steps, [])
      .filter((step) => step && ACTION_TYPES.includes(step.type))
      .slice(0, 6);
    if (!steps.length) throw new Error("This plan has no valid actions to recover.");

    const stored = safeJson(run.step_states, []);
    const states = steps.map((step, index) => {
      const found = stored[index];
      if (found && found.type === step.type) return found;
      const fresh = stepStatesFromSteps([step])[0];
      // A run with no step tracking gives no evidence of what already ran, so every
      // step is treated as potentially completed and needs an explicit retry.
      if (!stored.length) fresh.status = "running";
      return fresh;
    });

    const uncertain = states.filter((state) => state.status === "running");
    if (uncertain.length && !data.retry_uncertain) {
      for (const state of uncertain) state.status = "uncertain";
      await db.entities.AiRun.update(run.id, {
        status: "recovery_required",
        step_states: JSON.stringify(states),
        error: `Step "${uncertain[0].label}" was interrupted while it was running, so it may already have finished.`,
      });
      throw new Error(
        `"${uncertain[0].label}" was interrupted while it was running. Confirm the retry to finish the plan — each action is keyed to this plan, so a retry cannot create a duplicate.`,
      );
    }

    const token = newRef();
    const now = new Date();

    // Ownership is taken with ONE conditional write, and that write alone decides
    // the winner: the database applies filter and update together, so a request
    // whose filter no longer matches gets updated = 0 and stops.
    //  - A run that already carries a token is claimed by pinning that exact token.
    //  - A run from before tokens existed (field null or empty) is claimed by
    //    requiring it to still be empty, which this write itself then changes.
    // Both forms are the same compare-and-set, so legacy and current runs get an
    // identical guarantee. Nothing is migrated up front: the claim that wins
    // upgrades the record in place, and a loser changes nothing.
    const claimFilter = {
      id: run.id,
      workspace_id: data.workspace_id,
      status: run.status,
      ...(run.claim_token
        ? { claim_token: run.claim_token }
        : { $or: [{ claim_token: null }, { claim_token: "" }] }),
    };
    const claim = await db.entities.AiRun.updateMany(claimFilter, {
      $set: {
        status: "running",
        claim_token: token,
        started_at: now.toISOString(),
        heartbeat_at: now.toISOString(),
        lease_expires_at: new Date(now.getTime() + LEASE_MS).toISOString(),
        attempt_count: (Number(run.attempt_count) || 0) + 1,
        error: "",
        step_states: JSON.stringify(states),
      },
    });
    if (!claim?.updated) throw new Error("Another request is already recovering this plan.");

    // Post-condition, not the lock: the conditional write above is what excludes
    // other workers. This only proves the row now holds the token this request
    // wrote before any workspace data is touched.
    const claimedRun = await db.entities.AiRun.get(run.id);
    if (claimedRun.claim_token !== token) throw new Error("Another request is already recovering this plan.");

    // Uncertain steps are retried only on explicit confirmation.
    for (const state of states) if (state.status === "uncertain") state.status = "pending";

    const pendingAiSteps = states.filter((state) => state.status !== "completed" && AI_STEP_TYPES.includes(state.type));
    const brand = await resolveBrand(db, data.workspace_id, run.brand_id);
    const reserved = [];
    const usageIds = [];
    try {
      for (const state of pendingAiSteps) {
        const slot = await guardAiRequest(db, user, data.workspace_id, {
          action: state.type === "create_ideas" ? "ai_ideas" : "ai_generation",
        });
        reserved.push(slot.usageId);
        usageIds.push(slot.usageId);
      }
    } catch (error) {
      for (const usageId of reserved) await releaseUsage(db, usageId);
      await db.entities.AiRun.update(run.id, { status: "recovery_required", error: clip(error?.message, 400) });
      throw error;
    }

    let results;
    try {
      results = await executeSteps({
        db,
        context,
        user,
        workspaceId: data.workspace_id,
        brand,
        steps,
        usageIds,
        runId: run.id,
        states,
      });
    } catch (error) {
      for (const usageId of reserved) await releaseUsage(db, usageId);
      await db.entities.AiRun.update(run.id, {
        status: "recovery_required",
        error: clip(error?.message, 400),
        lease_expires_at: "",
      });
      throw error;
    }

    for (const usageId of reserved) await releaseUsage(db, usageId);

    const okCount = results.filter((r) => r.ok).length;
    const status = okCount === results.length ? "completed" : okCount === 0 ? "failed" : "partially_completed";
    const updated = await db.entities.AiRun.update(run.id, {
      status,
      results: JSON.stringify(results),
      completed_at: new Date().toISOString(),
      lease_expires_at: "",
      error: status === "completed" ? "" : results.find((r) => !r.ok)?.message ?? "A step failed.",
    });

    const summary = results.map((r) => `${r.ok ? "✓" : "✕"} ${r.label}: ${r.message}`).join("\n");
    await db.entities.AiMessage.create({
      workspace_id: data.workspace_id,
      conversation_id: run.conversation_id,
      role: "assistant",
      content: `Recovered plan: ${run.plan_title}\n\n${summary}`.slice(0, 4000),
      kind: status === "completed" ? "result" : "error",
      run_id: run.id,
      created_by_id: user.id,
    });

    await audit(db, user, data.workspace_id, "command.recovered", "AiRun", run.id, run.plan_title);
    await logActivity(db, user, data.workspace_id, {
      type: "command",
      description: `Command Center recovered "${clip(run.plan_title, 100)}" (${okCount} of ${results.length} steps complete)`,
      entityType: "AiRun",
      entityId: run.id,
      status: status === "completed" ? "success" : status === "failed" ? "failed" : "warning",
    });

    return { run: parseRun(updated) };
  });

export const cancelRun = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ workspace_id: z.string().min(1), run_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const db = svc(context);
    const membership = await membershipFor(db, context.user.id, data.workspace_id);
    assertCanWrite(membership);
    const run = await db.entities.AiRun.get(data.run_id);
    if (run.workspace_id !== data.workspace_id) throw new Error("Plan not found in this workspace.");
    if (run.status !== "proposed") throw new Error("Only a plan that has not run yet can be cancelled.");

    // Same compare-and-set as execution: cancelling and confirming cannot both win.
    const cancelled = await db.entities.AiRun.updateMany(
      { id: data.run_id, workspace_id: data.workspace_id, status: "proposed" },
      { $set: { status: "cancelled" } },
    );
    if (!cancelled?.updated) {
      const fresh = await db.entities.AiRun.get(data.run_id);
      if (fresh.status === "cancelled") return parseRun(fresh);
      throw new Error("This plan can no longer be cancelled: it is already running or has finished.");
    }
    return parseRun(await db.entities.AiRun.get(data.run_id));
  });
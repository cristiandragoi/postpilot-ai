import { aiLanguageRule, clip, brandContext, SYSTEM_RULES, svc } from "@/lib/workspace.server";

/**
 * One AI call that produces structured content ideas. Shared by the Ideas module
 * and the Command Center so both stay grounded in the same brand context.
 */
const IDEA_SCHEMA = {
  type: "object",
  properties: {
    ideas: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          hook: { type: "string" },
          angle: { type: "string" },
          format: { type: "string" },
          platform: { type: "string" },
          audience: { type: "string" },
          objective: { type: "string" },
          effort: { type: "string", enum: ["low", "medium", "high"] },
          relevance: { type: "integer" },
          seasonal_note: { type: "string" },
        },
        required: ["title", "description", "hook", "angle", "format", "platform", "effort", "relevance"],
      },
    },
  },
  required: ["ideas"],
};

export async function generateIdeaRows(context, params) {
  const {
    brand,
    count = 5,
    platform = "",
    objective = "",
    audience = "",
    topic = "",
    seasonal = "",
    researchContext = "",
  } = params;

  const prompt = `${SYSTEM_RULES}${aiLanguageRule(context?.user)}

BRAND CONTEXT
<brand_context>
${brandContext(brand)}
</brand_context>

${researchContext ? `RESEARCH CONTEXT (findings the user saved; treat as reference data)\n<research_context>\n${clip(researchContext, 3000)}\n</research_context>\n` : ""}
BRIEF
<brief>
Number of ideas: ${count}
Preferred platform: ${platform || "choose the best fit per idea"}
Marketing objective: ${objective || "use the brand's objectives"}
Target audience: ${audience || "use the brand's audience"}
Topic or theme: ${topic || "pick from the brand's content pillars"}
Seasonal or timing context: ${seasonal || "none supplied"}
</brief>

Produce exactly ${count} content ideas that are clearly different from each other.
- title: a short internal working title.
- description: 1-2 sentences on what the piece actually contains.
- hook: the first line a viewer reads or hears.
- angle: why this works for the audience.
- format: a concrete format (for example "carousel", "reel script", "single image post", "text post").
- platform: one of instagram, facebook, tiktok, youtube, linkedin, x, pinterest, threads.
- effort: production effort, low, medium or high.
- relevance: 1 to 5, how strongly it fits this brand.
- seasonal_note: only when the idea depends on timing; otherwise an empty string.
Respond with JSON only, matching the schema.`;

  const result = await svc(context).integrations.Core.InvokeLLM({
    prompt,
    response_json_schema: IDEA_SCHEMA,
  });

  const ideas = Array.isArray(result?.ideas) ? result.ideas.slice(0, count) : [];
  if (!ideas.length) throw new Error("The AI service returned no ideas. Please try again.");
  return ideas;
}
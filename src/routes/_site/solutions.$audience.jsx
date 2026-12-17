import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import CtaBand from "@/components/site/CtaBand";

const SOLUTIONS = {
  creators: {
    eyebrow: "For creators",
    title: "Keep a publishing rhythm without burning your evenings",
    intro:
      "You have the ideas and the audience. What runs out is the time between an idea and a finished post. PostPilot turns a single brief into several structured drafts you can refine in minutes.",
    points: [
      "One brand profile holds your voice so you stop re-explaining it",
      "Hooks, captions and hashtags arrive as separate, editable pieces",
      "Video formats return scene beats instead of a paragraph",
      "The calendar shows the gap before your audience notices it",
      "Free plan: one brand and ten generations a month",
    ],
    cta: "Start creating free",
  },
  businesses: {
    eyebrow: "For businesses",
    title: "Consistent brand output across every channel",
    intro:
      "Marketing teams do not struggle to write one post. They struggle to keep ten posts a month sounding like the same company. Brand profiles, content pillars and restricted topics make that the default.",
    points: [
      "Restricted topics keep the AI away from claims you cannot make",
      "Regulated categories are flagged for editorial review automatically",
      "Campaigns group a push so you can review it as a whole",
      "Every change is recorded in an audit trail",
      "Server-enforced AI limits keep spend predictable",
    ],
    cta: "Create a workspace",
  },
  agencies: {
    eyebrow: "For agencies",
    title: "Many brands, one operating system",
    intro:
      "Each client needs its own voice, its own guardrails and its own calendar. PostPilot is built around separate brand profiles inside a workspace, with room for more brands on higher plans.",
    points: [
      "Brand profiles per client, with tone, pillars and CTAs",
      "Content stays inside the workspace it was created in",
      "Campaigns per client push, not per account",
      "Export-ready drafts your client can review offline",
      "Multi-brand limits scale with the plan you choose",
    ],
    cta: "Explore agency plans",
  },
};

export const Route = createFileRoute("/_site/solutions/$audience")({
  head: ({ params }) => {
    const solution = SOLUTIONS[params.audience];
    return {
      meta: [
        { title: `${solution ? solution.eyebrow : "Solutions"} — PostPilot` },
        {
          name: "description",
          content: solution ? solution.intro.slice(0, 155) : "PostPilot solutions for creators, businesses and agencies.",
        },
      ],
    };
  },
  component: SolutionPage,
});

function SolutionPage() {
  const { audience } = Route.useParams();
  const solution = SOLUTIONS[audience];

  if (!solution) {
    return (
      <section className="container-page py-24 text-center">
        <h1 className="font-display text-2xl font-semibold">This solution page does not exist</h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">
          We have dedicated pages for creators, businesses and agencies.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Button asChild variant="outline">
            <Link to="/solutions/creators">For creators</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/solutions/businesses">For businesses</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/solutions/agencies">For agencies</Link>
          </Button>
        </div>
      </section>
    );
  }

  return (
    <>
      <section className="border-b border-border bg-muted/20">
        <div className="container-page py-16 sm:py-20">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">{solution.eyebrow}</p>
          <h1 className="mt-3 max-w-3xl font-display text-3xl font-semibold leading-[1.1] tracking-tight text-balance sm:text-5xl">
            {solution.title}
          </h1>
          <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">{solution.intro}</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className="rounded-full px-6">
              <Link to={audience === "agencies" ? "/pricing" : "/register"}>
                {solution.cta}
                <ArrowRight className="ml-1.5 size-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="rounded-full px-6">
              <Link to="/contact">Ask a question</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="container-page py-16">
        <div className="grid gap-3 sm:grid-cols-2">
          {solution.points.map((p) => (
            <div key={p} className="flex gap-3 rounded-xl border border-border bg-card px-4 py-3.5">
              <Check className="mt-0.5 size-4 shrink-0 text-primary" />
              <p className="text-[13px] leading-relaxed text-foreground/85">{p}</p>
            </div>
          ))}
        </div>
        <div className="mt-10 flex flex-wrap gap-2">
          {Object.entries(SOLUTIONS)
            .filter(([key]) => key !== audience)
            .map(([key, value]) => (
              <Button key={key} asChild variant="outline" size="sm" className="rounded-full">
                <Link to="/solutions/$audience" params={{ audience: key }}>
                  {value.eyebrow}
                </Link>
              </Button>
            ))}
        </div>
      </section>

      <CtaBand />
    </>
  );
}
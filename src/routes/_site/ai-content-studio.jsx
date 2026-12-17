import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import CtaBand from "@/components/site/CtaBand";
import SectionHeading from "@/components/site/SectionHeading";
import WorkflowSteps from "@/components/site/WorkflowSteps";
import { FORMATS } from "@/lib/content-meta";

export const Route = createFileRoute("/_site/ai-content-studio")({
  head: () => ({
    meta: [
      { title: "AI Content Studio — PostPilot" },
      {
        name: "description",
        content:
          "Generate structured social content — hooks, captions, hashtags, scripts and visual direction — grounded in your brand profile.",
      },
    ],
  }),
  component: StudioMarketingPage,
});

const OUTPUTS = [
  "Title for internal reference",
  "Opening hook",
  "Main content or spoken script",
  "Ready-to-post caption",
  "Hashtag set",
  "Call to action",
  "Visual recommendations",
  "Scene-by-scene video beats",
  "Suggested publication format",
  "A verification note when a claim needs a source",
];

const CONTROLS = [
  "Brand profile as context",
  "Content objective",
  "Target audience",
  "Platform and format",
  "Content category",
  "Language",
  "Tone of voice",
  "Content length",
  "Call to action",
  "1 to 3 variations per brief",
];

function StudioMarketingPage() {
  return (
    <>
      <section className="border-b border-border bg-muted/20">
        <div className="container-page grid items-center gap-10 py-16 lg:grid-cols-[1.1fr_0.9fr] sm:py-20">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">AI Content Studio</p>
            <h1 className="mt-3 font-display text-3xl font-semibold leading-[1.08] tracking-tight text-balance sm:text-5xl">
              Structured drafts, not a wall of generated text
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
              Every generation returns the pieces you actually need to publish: hook, body, caption, hashtags, CTA,
              visual direction and scene beats. Each section is editable, and each section can be regenerated on its
              own.
            </p>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg" className="rounded-full px-6">
                <Link to="/register">
                  Try it free
                  <ArrowRight className="ml-1.5 size-4" />
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="rounded-full px-6">
                <Link to="/pricing">See plans</Link>
              </Button>
            </div>
          </div>
          <div className="rounded-2xl border border-border bg-card p-6">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Each variation contains
            </p>
            <ul className="mt-4 grid gap-2">
              {OUTPUTS.map((o) => (
                <li key={o} className="flex gap-2 text-[13px] leading-snug text-foreground/85">
                  <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  {o}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section className="container-page py-16">
        <SectionHeading eyebrow="Controls" title="What you decide before generating" />
        <div className="mt-8 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {CONTROLS.map((c) => (
            <div key={c} className="rounded-xl border border-border bg-card px-3 py-2.5 text-[12.5px] text-foreground/80">
              {c}
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-muted/25 py-16">
        <div className="container-page">
          <SectionHeading eyebrow="Formats" title="Twelve starting points, one studio" />
          <div className="mt-8 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {FORMATS.map((f) => (
              <div key={f.id} className="rounded-xl border border-border bg-background px-3.5 py-3">
                <p className="text-[13px] font-medium">{f.label}</p>
                <p className="mt-0.5 text-[11px] capitalize text-muted-foreground">
                  {f.platform}
                  {f.video ? " · script" : ""}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page py-16">
        <SectionHeading eyebrow="Workflow" title="What happens after generation" />
        <div className="mt-9">
          <WorkflowSteps />
        </div>
        <p className="mt-6 max-w-2xl text-[12.5px] leading-relaxed text-muted-foreground">
          Financial, health and nutrition categories are flagged for editorial review, and every draft carrying an
          unverified claim shows a reminder before it can be scheduled. The AI never publishes anything on its own.
        </p>
      </section>

      <CtaBand
        title="Write your first brief in two minutes"
        body="Free includes one brand profile and ten generations a month — enough to judge whether the output fits your voice."
      />
    </>
  );
}
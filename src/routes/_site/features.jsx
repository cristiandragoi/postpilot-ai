import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Check, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import FeatureGrid from "@/components/site/FeatureGrid";
import WorkflowSteps from "@/components/site/WorkflowSteps";
import PlatformGrid from "@/components/site/PlatformGrid";
import CtaBand from "@/components/site/CtaBand";
import SectionHeading from "@/components/site/SectionHeading";

export const Route = createFileRoute("/_site/features")({
  head: () => ({
    meta: [
      { title: "Features — PostPilot" },
      {
        name: "description",
        content:
          "AI content generation, brand profiles, a scheduling calendar, campaigns and usage-aware limits — with a clear list of what is live now and what is planned.",
      },
    ],
  }),
  component: FeaturesPage,
});

const LIVE = [
  "Public marketing site and account registration",
  "Automatic workspace provisioning with tenant isolation",
  "Brand profiles with tone, pillars, keywords and restricted topics",
  "AI Content Studio: 12 formats, 8 platforms, 1–3 variations per brief",
  "Per-section regeneration, inline editing and duplication",
  "Draft library with a controlled status model",
  "Month, week, day and list calendar views with filters",
  "Campaign grouping for content",
  "Server-enforced AI usage limits and an audit trail",
  "Workspace data export",
];

const PLANNED = [
  "Live social account connections and automated publishing",
  "Approval workflow with reviewer roles",
  "Media library and image studio",
  "Analytics and engagement reporting from real channel data",
  "Growth recommendations driven by measured performance",
  "Automation workflows and agentic task execution",
  "Team invitations and role-based permissions",
  "Subscription billing",
  "External orchestration API for Helix AgenticOS",
];

function FeaturesPage() {
  return (
    <>
      <section className="border-b border-border bg-muted/20">
        <div className="container-page py-16 sm:py-20">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Features</p>
          <h1 className="mt-3 max-w-3xl font-display text-3xl font-semibold leading-[1.1] tracking-tight text-balance sm:text-5xl">
            A production system for social content, not a prompt box
          </h1>
          <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
            PostPilot keeps the parts that actually repeat: brand context, structured drafts, a status model and a
            calendar. Here is exactly what is working today, and what is still being built.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className="rounded-full px-6">
              <Link to="/register">
                Start free
                <ArrowRight className="ml-1.5 size-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="rounded-full px-6">
              <Link to="/ai-content-studio">Look inside the studio</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="container-page py-16 sm:py-20">
        <FeatureGrid />
      </section>

      <section className="border-y border-border bg-muted/25 py-16 sm:py-20">
        <div className="container-page">
          <SectionHeading eyebrow="Workflow" title="Brief, generate, review, schedule" />
          <div className="mt-9">
            <WorkflowSteps />
          </div>
        </div>
      </section>

      <section className="container-page py-16 sm:py-20">
        <SectionHeading
          eyebrow="Honest status"
          title="What is live now, and what is next"
          body="We would rather show you a short list that works than a long list that does not."
        />
        <div className="mt-9 grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-border bg-card p-6">
            <div className="flex items-center gap-2">
              <span className="grid size-7 place-items-center rounded-full bg-[hsl(150_55%_94%)] text-[hsl(155_65%_26%)] dark:bg-[hsl(155_40%_16%)] dark:text-[hsl(150_60%_76%)]">
                <Check className="size-3.5" />
              </span>
              <h3 className="font-display text-sm font-semibold">Available now</h3>
            </div>
            <ul className="mt-4 space-y-2.5">
              {LIVE.map((item) => (
                <li key={item} className="flex gap-2 text-[13px] leading-relaxed text-foreground/85">
                  <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-2xl border border-dashed border-border bg-card/60 p-6">
            <div className="flex items-center gap-2">
              <span className="grid size-7 place-items-center rounded-full bg-muted text-muted-foreground">
                <Clock className="size-3.5" />
              </span>
              <h3 className="font-display text-sm font-semibold">Planned, not shipped</h3>
            </div>
            <ul className="mt-4 space-y-2.5">
              {PLANNED.map((item) => (
                <li key={item} className="flex gap-2 text-[13px] leading-relaxed text-muted-foreground">
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-border" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <PlatformGrid />
      <CtaBand />
    </>
  );
}
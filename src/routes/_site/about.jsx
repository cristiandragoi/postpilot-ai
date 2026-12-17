import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import CtaBand from "@/components/site/CtaBand";
import SectionHeading from "@/components/site/SectionHeading";

export const Route = createFileRoute("/_site/about")({
  head: () => ({
    meta: [
      { title: "About — PostPilot" },
      {
        name: "description",
        content:
          "Why PostPilotGUI AI exists: a social media production system built around brand context, structured drafts and honest engineering.",
      },
    ],
  }),
  component: AboutPage,
});

const PRINCIPLES = [
  {
    title: "Functionality over decoration",
    body: "A screen earns its place by helping you finish a task. If something is not built yet, it is labelled as planned instead of pretending to work.",
  },
  {
    title: "No invented numbers",
    body: "Analytics only appear when real channel data exists. We do not show placeholder engagement rates, customer counts or testimonials dressed up as evidence.",
  },
  {
    title: "Nothing publishes itself",
    body: "External publishing requires an authorised connection and a human decision. Until those connections are approved, PostPilot prepares and exports.",
  },
  {
    title: "Costs stay visible",
    body: "AI generations are counted against your plan on the server, so a limit cannot be bypassed and a bill cannot surprise you.",
  },
];

function AboutPage() {
  return (
    <>
      <section className="border-b border-border bg-muted/20">
        <div className="container-page py-16 sm:py-20">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">About</p>
          <h1 className="mt-3 max-w-3xl font-display text-3xl font-semibold leading-[1.1] tracking-tight text-balance sm:text-5xl">
            Built for the unglamorous middle of social media work
          </h1>
          <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
            Most social tools are good at scheduling or good at generating. The part that actually hurts is the space
            between: remembering what a brand sounds like, keeping drafts findable, and knowing what is approved and
            what is not.
          </p>
          <p className="mt-4 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
            PostPilotGUI AI is being built as that middle layer — a workspace where brand context, AI drafts, review
            status and the calendar live together, so a small team can publish consistently without a spreadsheet
            holding it together.
          </p>
        </div>
      </section>

      <section className="container-page py-16">
        <SectionHeading eyebrow="Principles" title="How we build it" />
        <div className="mt-9 grid gap-4 sm:grid-cols-2">
          {PRINCIPLES.map((p) => (
            <div key={p.title} className="rounded-2xl border border-border bg-card p-6">
              <h3 className="font-display text-sm font-semibold">{p.title}</h3>
              <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{p.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-border bg-muted/25 py-16">
        <div className="container-page grid gap-10 lg:grid-cols-2">
          <div>
            <SectionHeading eyebrow="Where we are" title="An early, working product" />
            <p className="mt-4 text-[14px] leading-relaxed text-muted-foreground">
              This is the first implementation phase: marketing site, accounts, workspace isolation, brand management,
              the AI Content Studio, a draft library and a content calendar. Publishing integrations, analytics and
              team features follow in later phases.
            </p>
            <p className="mt-3 text-[14px] leading-relaxed text-muted-foreground">
              We deliberately do not claim GDPR compliance, certifications or performance benchmarks until the
              operational and legal work behind them is complete and independently reviewed.
            </p>
            <Button asChild variant="outline" className="mt-6 rounded-full">
              <Link to="/features">
                See the feature status
                <ArrowRight className="ml-1.5 size-4" />
              </Link>
            </Button>
          </div>
          <div className="rounded-2xl border border-border bg-card p-6">
            <h3 className="font-display text-sm font-semibold">Operating entity</h3>
            <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
              Company details, registration information and the responsible contact for this service are published on
              the imprint page. These are placeholders until the owner confirms the final legal wording.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline">
                <Link to="/imprint">Imprint</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to="/privacy">Privacy policy</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to="/contact">Contact</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      <CtaBand />
    </>
  );
}
import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import CtaBand from "@/components/site/CtaBand";
import SectionHeading from "@/components/site/SectionHeading";
import PlatformGrid from "@/components/site/PlatformGrid";

export const Route = createFileRoute("/_site/social-media-management")({
  head: () => ({
    meta: [
      { title: "Social media management — PostPilot" },
      {
        name: "description",
        content:
          "A calendar, a controlled status model and an approval-ready workflow for social content — with an honest view of which channel connections exist yet.",
      },
    ],
  }),
  component: SocialManagementPage,
});

const STATUSES = [
  ["Idea", "Captured but not written."],
  ["Draft", "Being written or edited."],
  ["Generated", "Produced by the studio, not reviewed."],
  ["Review required", "Regulated or claim-sensitive, waiting for a human."],
  ["Approved", "Cleared to schedule."],
  ["Scheduled", "Has a date and time on the calendar."],
  ["Publishing", "Reserved for the publishing pipeline."],
  ["Published", "Requires an authorised channel connection."],
  ["Failed", "A publishing attempt that did not complete."],
  ["Cancelled", "Deliberately dropped."],
  ["Archived", "Kept for reference, out of the way."],
];

const CONNECTION_STATES = [
  ["Not connected", "No credentials exist for this channel."],
  ["Authorization required", "Credentials exist but permission is missing."],
  ["Integration unavailable", "The platform does not offer the required API access yet."],
  ["Token expired", "A connection exists but must be re-authorised."],
  ["Connection error", "A connection exists and is failing."],
  ["Connected", "A working, authorised connection."],
];

function SocialManagementPage() {
  return (
    <>
      <section className="border-b border-border bg-muted/20">
        <div className="container-page py-16 sm:py-20">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Social media management</p>
          <h1 className="mt-3 max-w-3xl font-display text-3xl font-semibold leading-[1.1] tracking-tight text-balance sm:text-5xl">
            Know what is approved, what is scheduled, and what is still a draft
          </h1>
          <p className="mt-5 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
            The calendar is the operational heart of PostPilot. Content moves through explicit states, and the system
            only offers transitions that make sense — so nobody schedules something that was never reviewed.
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className="rounded-full px-6">
              <Link to="/register">
                Start free
                <ArrowRight className="ml-1.5 size-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="rounded-full px-6">
              <Link to="/features">See what is live</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="container-page py-16">
        <div className="grid gap-10 lg:grid-cols-2">
          <div>
            <SectionHeading
              eyebrow="Status model"
              title="Eleven states, controlled transitions"
              body="A published item cannot silently become a draft. A scheduled item keeps its date. Each change is recorded in the workspace audit trail."
            />
            <ul className="mt-6 space-y-2">
              {STATUSES.map(([name, note]) => (
                <li key={name} className="flex gap-3 text-[12.5px] leading-relaxed">
                  <span className="w-32 shrink-0 font-medium">{name}</span>
                  <span className="text-muted-foreground">{note}</span>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <SectionHeading
              eyebrow="Connections"
              title="Honest connection states"
              body="Every channel shows exactly one of these states. There is no fake “connected” badge and no simulated post."
            />
            <ul className="mt-6 space-y-2">
              {CONNECTION_STATES.map(([name, note]) => (
                <li key={name} className="rounded-lg border border-border bg-card px-3.5 py-2.5">
                  <p className="text-[12.5px] font-medium">{name}</p>
                  <p className="text-[11.5px] text-muted-foreground">{note}</p>
                </li>
              ))}
            </ul>
            <p className="mt-4 text-[11.5px] leading-relaxed text-muted-foreground">
              Today every channel sits at “not connected”. Until platform API access is approved, the workflow ends with
              a clean export you publish manually.
            </p>
          </div>
        </div>
      </section>

      <PlatformGrid />
      <CtaBand />
    </>
  );
}
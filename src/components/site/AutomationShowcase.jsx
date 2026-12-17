import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import SectionHeading from "@/components/site/SectionHeading";

const AVAILABLE = [
  "Brand-grounded content generation with review flags",
  "AI Command Center with confirmable execution plans",
  "Content ideas board with research references",
  "Live web research with stored sources",
  "Calendar scheduling and status workflow",
  "Activity feed and workspace data export",
];

const PLANNED = [
  "Direct publishing to social accounts",
  "Approval queue with reviewer roles",
  "Media library and templates",
  "Analytics from connected channels",
  "Billing and plan upgrades",
];

export default function AutomationShowcase() {
  return (
    <section className="container-page py-16 sm:py-24">
      <SectionHeading
        eyebrow="Automation"
        title="What runs today, and what does not yet"
        body="A short, honest list. Nothing in the planned column is simulated anywhere in the product."
      />
      <div className="mt-10 grid gap-3 md:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="flex items-center gap-2 font-display text-[13px] font-semibold">
            <Check className="size-4 text-primary" />
            Available now
          </p>
          <ul className="mt-3 space-y-2">
            {AVAILABLE.map((line) => (
              <li key={line} className="flex items-start gap-2 text-[12.5px] leading-relaxed">
                <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
                {line}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-dashed border-border bg-muted/30 p-5">
          <p className="flex items-center gap-2 font-display text-[13px] font-semibold text-muted-foreground">
            <Clock className="size-4" />
            Planned
          </p>
          <ul className="mt-3 space-y-2">
            {PLANNED.map((line) => (
              <li key={line} className="flex items-start gap-2 text-[12.5px] leading-relaxed text-muted-foreground">
                <Clock className="mt-0.5 size-3.5 shrink-0" />
                {line}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
            Publishing needs approved platform integrations for each network. Until those exist, PostPilot prepares the
            content and you publish it yourself.
          </p>
          <Button asChild size="sm" variant="outline" className="mt-3 rounded-full">
            <Link to="/features">
              Compare in detail
              <ArrowRight className="ml-1 size-3.5" />
            </Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
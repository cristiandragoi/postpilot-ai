import { Link } from "@tanstack/react-router";
import { ArrowRight, Check, ShieldCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import SectionHeading from "@/components/site/SectionHeading";

const STEPS = [
  { label: "Create campaign “Seven-day Instagram sprint”", meta: "Create campaign · changes your workspace" },
  { label: "Generate 7 content ideas for the campaign", meta: "Create content ideas · changes your workspace" },
  { label: "Generate 3 drafts and place them on the calendar", meta: "Generate drafts · changes your workspace" },
];

export default function CommandCenterShowcase() {
  return (
    <section className="container-page py-16 sm:py-24">
      <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
        <div>
          <SectionHeading
            eyebrow="AI Command Center"
            title="Describe the outcome. Review the plan. Then it runs."
            body="The Command Center is an operations console, not a chat widget. It reads your brand profile, drafts, campaigns and calendar, proposes a numbered plan, and waits for your confirmation before anything changes."
          />
          <ul className="mt-6 space-y-2.5">
            {[
              "Persistent conversations with rename and delete",
              "Every action runs through the same server-side permission and quota checks",
              "Read-only questions run immediately; anything that writes needs your approval",
              "Links straight to the drafts, campaigns and calendar entries it created",
            ].map((line) => (
              <li key={line} className="flex items-start gap-2 text-[13px] leading-relaxed">
                <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                {line}
              </li>
            ))}
          </ul>
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Button asChild size="lg" className="rounded-full">
              <Link to="/register">
                Open the Command Center
                <ArrowRight className="ml-1 size-4" />
              </Link>
            </Button>
            <span className="flex items-center gap-1.5 text-[12px] text-muted-foreground">
              <ShieldCheck className="size-3.5" />
              No publishing without a real channel connection
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
          <div className="flex items-center gap-2 border-b border-border pb-2.5">
            <Sparkles className="size-3.5 text-primary" />
            <p className="text-[12px] font-medium">Example plan</p>
            <Badge variant="outline" className="ml-auto rounded-full border-[hsl(43_85%_82%)] bg-[hsl(43_95%_94%)] px-2 py-0.5 text-[10px] text-[hsl(35_85%_32%)] dark:border-[hsl(35_45%_30%)] dark:bg-[hsl(35_50%_18%)] dark:text-[hsl(43_95%_78%)]">
              Waiting for confirmation
            </Badge>
          </div>

          <div className="mt-3 flex justify-end">
            <p className="max-w-[85%] rounded-2xl bg-primary px-3 py-2 text-[12px] leading-relaxed text-primary-foreground">
              Create a seven-day Instagram campaign for my brand.
            </p>
          </div>

          <div className="mt-3 rounded-xl border border-border bg-background/70 p-3">
            <p className="text-[12.5px] font-medium">Seven-day Instagram sprint</p>
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted-foreground">
              Creates one campaign, seven ideas and three scheduled drafts. Nothing is published.
            </p>
            <ol className="mt-2.5 space-y-1.5">
              {STEPS.map((step, index) => (
                <li key={step.label} className="flex items-start gap-2 rounded-lg border border-border/70 bg-card px-2.5 py-2">
                  <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-muted text-[9px] font-semibold text-muted-foreground">
                    {index + 1}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-[11.5px] font-medium leading-snug">{step.label}</span>
                    <span className="block text-[10.5px] text-muted-foreground">{step.meta}</span>
                  </span>
                </li>
              ))}
            </ol>
            <p className="mt-2.5 text-[10.5px] text-muted-foreground">
              Example of the plan format. The plan you get is generated from your own workspace.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
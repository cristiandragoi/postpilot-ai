import { Link } from "@tanstack/react-router";
import { ArrowRight, Building2, Sparkles, Users } from "lucide-react";
import SectionHeading from "@/components/site/SectionHeading";

const AUDIENCES = [
  {
    icon: Sparkles,
    title: "Solo creators",
    body: "One brand, a steady posting rhythm and no blank-page days. Ideas and drafts in minutes, scheduled on a calendar you control.",
    to: "/solutions/creators",
  },
  {
    icon: Building2,
    title: "Small businesses",
    body: "Keep a consistent voice across campaigns while the research and calendar do the remembering for you.",
    to: "/solutions/businesses",
  },
  {
    icon: Users,
    title: "Agencies & studios",
    body: "Many brands, one system. Brand profiles keep each client's voice separate, and every action is logged per workspace.",
    to: "/solutions/agencies",
  },
];

export default function AudienceGrid() {
  return (
    <section className="border-y border-border bg-muted/25 py-16 sm:py-24">
      <div className="container-page">
        <SectionHeading
          eyebrow="Who it is for"
          title="Built for the people who actually ship the content"
          body="The same workspace adapts to a single creator or a studio with several clients."
        />
        <div className="mt-10 grid gap-3 md:grid-cols-3">
          {AUDIENCES.map((audience) => {
            const Icon = audience.icon;
            return (
              <Link
                key={audience.title}
                to={audience.to}
                className="group rounded-xl border border-border bg-card p-5 transition-colors hover:border-primary/40"
              >
                <span className="grid size-9 place-items-center rounded-lg bg-accent text-accent-foreground">
                  <Icon className="size-4" />
                </span>
                <p className="mt-3 font-display text-[14px] font-semibold">{audience.title}</p>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">{audience.body}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-[12px] font-medium text-primary">
                  Learn more
                  <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
import { Link } from "@tanstack/react-router";
import { ArrowRight, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import SectionHeading from "@/components/site/SectionHeading";

const EVIDENCE = [
  {
    label: "Web source",
    tone: "border-[hsl(150_45%_82%)] bg-[hsl(150_55%_94%)] text-[hsl(155_65%_26%)] dark:border-[hsl(155_35%_28%)] dark:bg-[hsl(155_40%_16%)] dark:text-[hsl(150_60%_76%)]",
    body: "The AI web search returned a page for this finding. The link, the publication date and the retrieval time are stored with it.",
  },
  {
    label: "AI interpretation",
    tone: "border-[hsl(214_80%_88%)] bg-[hsl(214_90%_96%)] text-[hsl(214_80%_38%)] dark:border-[hsl(214_50%_30%)] dark:bg-[hsl(214_60%_18%)] dark:text-[hsl(214_90%_80%)]",
    body: "The model's reading of what it found, without a single attributable page. Useful as a starting point, never as a citation.",
  },
  {
    label: "Hypothesis",
    tone: "border-[hsl(43_85%_82%)] bg-[hsl(43_95%_94%)] text-[hsl(35_85%_32%)] dark:border-[hsl(35_45%_30%)] dark:bg-[hsl(35_50%_18%)] dark:text-[hsl(43_95%_78%)]",
    body: "An idea with no source behind it. Labelled honestly so it never gets mistaken for research.",
  },
];

export default function ResearchShowcase() {
  return (
    <section className="border-y border-border bg-muted/25 py-16 sm:py-24">
      <div className="container-page">
        <SectionHeading
          eyebrow="Viral content research"
          title="Research that shows its evidence, not just its confidence"
          body="Live web research with stored sources, or ideation when you want speed. Every finding is labelled by what it actually is, so nobody on your team mistakes a guess for a fact."
        />

        <div className="mt-10 grid gap-3 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-2.5">
            {EVIDENCE.map((row) => (
              <div key={row.label} className="rounded-xl border border-border bg-card p-4">
                <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${row.tone}`}>
                  {row.label}
                </span>
                <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">{row.body}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-border bg-card p-4">
            <p className="text-[12.5px] font-semibold">What every research project stores</p>
            <ul className="mt-2.5 space-y-2 text-[12px] leading-relaxed text-muted-foreground">
              {[
                "Niche, keywords, audience, market, language and platform",
                "Source URL, source title and publication date where one exists",
                "The exact retrieval timestamp for the whole run",
                "Bookmarks, and a one-click path to an idea or a draft",
              ].map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <Link2 className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  {line}
                </li>
              ))}
            </ul>
            <p className="mt-3 rounded-lg bg-muted/70 px-3 py-2 text-[11px] leading-relaxed">
              PostPilot never invents views, likes, engagement rates or trend rankings. If a number is not in a source,
              it is not shown.
            </p>
            <Button asChild size="sm" variant="outline" className="mt-3 rounded-full">
              <Link to="/features">
                See the full feature list
                <ArrowRight className="ml-1 size-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
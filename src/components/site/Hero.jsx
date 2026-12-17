import { Link } from "@tanstack/react-router";
import { ArrowRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import HeroPreview from "@/components/site/HeroPreview";

export default function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] surface-grid" aria-hidden="true" />
      <div className="container-page relative grid items-center gap-14 pb-16 pt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-10 lg:pb-24 lg:pt-24">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground shadow-sm">
            <Sparkles className="size-3.5 text-primary" />
            AI social media command center
          </div>
          <h1 className="mt-6 font-display text-[2.6rem] font-semibold leading-[1.04] tracking-[-0.03em] text-balance sm:text-6xl">
            Create. Automate.
            <br />
            Publish. <span className="text-primary">Grow.</span>
          </h1>
          <p className="mt-6 max-w-lg text-[15px] leading-relaxed text-muted-foreground sm:text-base">
            PostPilotGUI AI brings brand profiles, AI content generation, review and scheduling into a
            single workspace — so your team ships consistent social content without the busywork.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg" className="rounded-full px-6">
              <Link to="/register">
                Start free
                <ArrowRight className="ml-1.5 size-4" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="rounded-full px-6">
              <Link to="/features">See how it works</Link>
            </Button>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">
            Free plan included · No credit card required · 10 AI generations per month
          </p>
        </div>
        <HeroPreview />
      </div>
    </section>
  );
}
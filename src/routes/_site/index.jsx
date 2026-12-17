import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import Hero from "@/components/site/Hero";
import PlatformGrid from "@/components/site/PlatformGrid";
import CommandCenterShowcase from "@/components/site/CommandCenterShowcase";
import FeatureGrid from "@/components/site/FeatureGrid";
import ResearchShowcase from "@/components/site/ResearchShowcase";
import AutomationShowcase from "@/components/site/AutomationShowcase";
import WorkflowSteps from "@/components/site/WorkflowSteps";
import AudienceGrid from "@/components/site/AudienceGrid";
import PricingCards from "@/components/site/PricingCards";
import FaqAccordion from "@/components/site/FaqAccordion";
import CtaBand from "@/components/site/CtaBand";
import SectionHeading from "@/components/site/SectionHeading";

export const Route = createFileRoute("/_site/")({
  head: () => ({
    meta: [
      { title: "PostPilot — The AI marketing operating system" },
      {
        name: "description",
        content:
          "PostPilotGUI AI is an AI marketing operating system: a Command Center that plans and executes, brand-grounded content generation, evidence-labelled research and a scheduling calendar in one workspace.",
      },
    ],
  }),
  component: HomePage,
});

function HomePage() {
  return (
    <>
      <Hero />
      <PlatformGrid />

      <CommandCenterShowcase />

      <section className="border-y border-border bg-muted/25 py-16 sm:py-24">
        <div className="container-page">
          <SectionHeading
            eyebrow="Content creation"
            title="Everything a social team touches, in one place"
            body="PostPilot replaces the folder of prompts, the shared spreadsheet and the scattered drafts with a single system that remembers your brands."
          />
          <div className="mt-10">
            <FeatureGrid />
          </div>
        </div>
      </section>

      <ResearchShowcase />

      <AutomationShowcase />

      <section className="border-y border-border bg-muted/25 py-16 sm:py-24">
        <div className="container-page">
          <SectionHeading
            eyebrow="How it works"
            title="From brief to calendar in four steps"
            body="The studio is built around a repeatable production loop, not a one-off chat."
          />
          <div className="mt-10">
            <WorkflowSteps />
          </div>
        </div>
      </section>

      <AudienceGrid />

      <section className="container-page py-16 sm:py-24">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SectionHeading
            eyebrow="Pricing"
            title="Start free, scale when the output grows"
            body="Prices and limits below are the launch proposal. Billing is not activated yet — every account starts on Free."
          />
          <Link
            to="/pricing"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
          >
            Full plan comparison
            <ArrowRight className="size-3.5" />
          </Link>
        </div>
        <div className="mt-10">
          <PricingCards />
        </div>
      </section>

      <section className="border-t border-border bg-muted/25 py-16 sm:py-24">
        <div className="container-page grid gap-10 lg:grid-cols-[0.85fr_1.15fr]">
          <SectionHeading
            eyebrow="Questions"
            title="Straight answers before you sign up"
            body="Including the parts that are not finished yet — you should know exactly what you are getting in this phase."
          />
          <FaqAccordion />
        </div>
      </section>

      <CtaBand />
    </>
  );
}
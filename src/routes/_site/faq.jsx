import { createFileRoute } from "@tanstack/react-router";
import FaqAccordion from "@/components/site/FaqAccordion";
import CtaBand from "@/components/site/CtaBand";
import { FAQ_ITEMS } from "@/lib/faq";

export const Route = createFileRoute("/_site/faq")({
  head: () => ({
    meta: [
      { title: "FAQ — PostPilot" },
      { name: "description", content: "Answers about PostPilot's AI studio, publishing status, plans, data and limits." },
    ],
  }),
  component: FaqPage,
});

function FaqPage() {
  return (
    <>
      <section className="border-b border-border bg-muted/20">
        <div className="container-page py-16 sm:py-20">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">FAQ</p>
          <h1 className="mt-3 max-w-2xl font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            Questions, answered plainly
          </h1>
          <p className="mt-4 max-w-xl text-[14.5px] leading-relaxed text-muted-foreground">
            Including what the platform does not do yet — that part matters as much as the feature list.
          </p>
        </div>
      </section>
      <section className="container-page max-w-3xl py-14">
        <FaqAccordion />
      </section>
      <CtaBand />
    </>
  );
}
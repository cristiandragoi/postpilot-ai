import { createFileRoute } from "@tanstack/react-router";
import { Check, Minus } from "lucide-react";
import PricingCards from "@/components/site/PricingCards";
import FaqAccordion from "@/components/site/FaqAccordion";
import CtaBand from "@/components/site/CtaBand";
import SectionHeading from "@/components/site/SectionHeading";
import { PLAN_ORDER, PLANS } from "@/lib/plans";
import { FAQ_ITEMS } from "@/lib/faq";

export const Route = createFileRoute("/_site/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — PostPilot" },
      {
        name: "description",
        content:
          "PostPilot plans: Free, Creator €19, Professional €49 and Agency €99 per month, with brand profiles and monthly AI generations per plan.",
      },
    ],
  }),
  component: PricingPage,
});

const ROWS = [
  { label: "Brand profiles", key: "brands" },
  { label: "AI generations / month", key: "generations" },
];

const CAPABILITIES = [
  { label: "AI Content Studio", plans: ["free", "creator", "professional", "agency"] },
  { label: "Draft library & status model", plans: ["free", "creator", "professional", "agency"] },
  { label: "Content calendar", plans: ["free", "creator", "professional", "agency"] },
  { label: "Campaigns", plans: ["creator", "professional", "agency"] },
  { label: "Data export", plans: ["free", "creator", "professional", "agency"] },
  { label: "Team collaboration", plans: [] },
  { label: "Approval workflows", plans: [] },
  { label: "Automated publishing", plans: [] },
];

function PricingPage() {
  return (
    <>
      <section className="border-b border-border bg-muted/20">
        <div className="container-page py-16 text-center sm:py-20">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">Pricing</p>
          <h1 className="mx-auto mt-3 max-w-2xl font-display text-3xl font-semibold leading-[1.1] tracking-tight text-balance sm:text-5xl">
            Plans that scale with your output
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-[15px] leading-relaxed text-muted-foreground">
            These are the launch proposals. Billing is not activated in this phase, so every new account runs on Free
            limits — enforced on the server, not in the browser.
          </p>
        </div>
      </section>

      <section className="container-page -mt-2 py-14 sm:py-16">
        <PricingCards />
      </section>

      <section className="border-y border-border bg-muted/25 py-16">
        <div className="container-page">
          <SectionHeading eyebrow="Comparison" title="What each plan includes" />
          <div className="mt-8 overflow-x-auto rounded-2xl border border-border bg-card">
            <table className="w-full min-w-[640px] text-left text-[13px]">
              <thead>
                <tr className="border-b border-border bg-muted/40">
                  <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Feature
                  </th>
                  {PLAN_ORDER.map((id) => (
                    <th key={id} className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {PLANS[id].name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ROWS.map((row) => (
                  <tr key={row.label} className="border-b border-border">
                    <td className="px-5 py-3 font-medium">{row.label}</td>
                    {PLAN_ORDER.map((id) => (
                      <td key={id} className="px-5 py-3 text-muted-foreground">
                        {PLANS[id][row.key].toLocaleString("en-US")}
                      </td>
                    ))}
                  </tr>
                ))}
                {CAPABILITIES.map((row) => (
                  <tr key={row.label} className="border-b border-border last:border-0">
                    <td className="px-5 py-3 font-medium">{row.label}</td>
                    {PLAN_ORDER.map((id) => (
                      <td key={id} className="px-5 py-3">
                        {row.plans.includes(id) ? (
                          <Check className="size-4 text-primary" />
                        ) : (
                          <Minus className="size-4 text-muted-foreground/40" />
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            Team collaboration, approval workflows and automated publishing are not available on any plan yet — they
            depend on features still in development and on platform API approvals.
          </p>
        </div>
      </section>

      <section className="container-page py-16">
        <SectionHeading eyebrow="Billing questions" title="Before you choose" />
        <div className="mt-8">
          <FaqAccordion items={FAQ_ITEMS.slice(2)} />
        </div>
      </section>

      <CtaBand
        title="Start on Free, decide later"
        body="Create a workspace, add one brand and generate ten pieces this month. No card, no commitment."
      />
    </>
  );
}
import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PLAN_ORDER, PLANS } from "@/lib/plans";
import { cn } from "@/lib/utils";

export default function PricingCards({ highlight = "professional", className = "" }) {
  return (
    <div className={cn("grid gap-5 md:grid-cols-2 xl:grid-cols-4", className)}>
      {PLAN_ORDER.map((id) => {
        const plan = PLANS[id];
        const featured = id === highlight;
        return (
          <div
            key={id}
            className={cn(
              "relative flex flex-col rounded-2xl border bg-card p-6 transition-shadow",
              featured
                ? "border-primary/40 shadow-xl shadow-primary/10 ring-1 ring-primary/20"
                : "border-border shadow-sm hover:shadow-md",
            )}
          >
            {featured && (
              <Badge className="absolute -top-2.5 left-6 rounded-full bg-primary px-2.5 py-0.5 text-[10px] uppercase tracking-wider text-primary-foreground">
                Most chosen
              </Badge>
            )}
            <h3 className="font-display text-base font-semibold">{plan.name}</h3>
            <p className="mt-1 text-xs text-muted-foreground">{plan.tagline}</p>
            <div className="mt-5 flex items-baseline gap-1">
              <span className="font-display text-4xl font-semibold tracking-tight">€{plan.price}</span>
              <span className="text-xs text-muted-foreground">/month</span>
            </div>
            <p className="mt-1.5 text-xs text-muted-foreground">
              {plan.brands} {plan.brands === 1 ? "brand" : "brands"} · {plan.generations.toLocaleString("en-US")} AI generations
            </p>
            <ul className="mt-5 flex-1 space-y-2.5">
              {plan.features.map((f) => (
                <li key={f} className="flex gap-2 text-[13px] leading-snug text-foreground/85">
                  <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <Button
              asChild
              variant={featured ? "default" : "outline"}
              className="mt-6 w-full rounded-full"
            >
              <Link to="/register">{id === "free" ? "Start free" : `Choose ${plan.name}`}</Link>
            </Button>
          </div>
        );
      })}
    </div>
  );
}
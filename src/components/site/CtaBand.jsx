import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function CtaBand({
  title = "Bring your social content under one roof",
  body = "Start with a brand profile and a single brief. The free plan is enough to see whether the studio fits how you work.",
  primary = { label: "Create your workspace", to: "/register" },
  secondary = { label: "Compare plans", to: "/pricing" },
}) {
  return (
    <section className="container-page py-16 sm:py-20">
      <div className="relative overflow-hidden rounded-3xl border border-primary/20 bg-gradient-to-br from-primary/[0.07] via-[hsl(262_80%_66%)]/[0.07] to-transparent px-7 py-12 text-center sm:px-14">
        <h2 className="mx-auto max-w-xl font-display text-2xl font-semibold tracking-tight text-balance sm:text-[2rem]">
          {title}
        </h2>
        <p className="mx-auto mt-3 max-w-lg text-sm leading-relaxed text-muted-foreground">{body}</p>
        <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
          <Button asChild size="lg" className="rounded-full px-6">
            <Link to={primary.to}>
              {primary.label}
              <ArrowRight className="ml-1.5 size-4" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="rounded-full bg-background/60 px-6">
            <Link to={secondary.to}>{secondary.label}</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
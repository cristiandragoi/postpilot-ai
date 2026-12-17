import { Badge } from "@/components/ui/badge";

const NAV = ["Overview", "Studio", "Calendar", "Brands", "Campaigns"];
const KPIS = [
  { label: "Drafts", value: "12" },
  { label: "Scheduled", value: "8" },
  { label: "AI usage", value: "34%" },
];

export default function HeroPreview() {
  return (
    <div className="relative">
      <div className="absolute -inset-4 -z-10 rounded-[2rem] bg-gradient-to-br from-primary/15 via-[hsl(262_80%_66%)]/10 to-transparent blur-2xl" />
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-2xl shadow-primary/10">
        <div className="flex items-center gap-2 border-b border-border bg-muted/50 px-4 py-2.5">
          <span className="size-2 rounded-full bg-border" />
          <span className="size-2 rounded-full bg-border" />
          <span className="size-2 rounded-full bg-border" />
          <span className="ml-2 truncate text-[11px] font-medium text-muted-foreground">
            postpilotgui.com/dashboard
          </span>
          <Badge variant="secondary" className="ml-auto shrink-0 rounded-full text-[10px] font-medium">
            Sample preview
          </Badge>
        </div>

        <div className="grid grid-cols-[44px_1fr] sm:grid-cols-[132px_1fr]">
          <div className="space-y-1 border-r border-border bg-muted/25 p-2.5 sm:p-3">
            <div className="mb-3 flex items-center gap-2 px-1">
              <span className="size-6 rounded-lg bg-primary" />
              <span className="hidden text-[11px] font-semibold sm:block">PostPilot</span>
            </div>
            {NAV.map((n, i) => (
              <div
                key={n}
                className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] ${
                  i === 0 ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground"
                }`}
              >
                <span className={`size-1.5 rounded-full ${i === 0 ? "bg-primary" : "bg-border"}`} />
                <span className="hidden sm:block">{n}</span>
              </div>
            ))}
          </div>

          <div className="space-y-3 p-3 sm:p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-muted-foreground">Overview</p>
                <p className="font-display text-sm font-semibold">Nordic Coffee Co.</p>
              </div>
              <span className="rounded-full bg-primary px-2.5 py-1 text-[10px] font-medium text-primary-foreground">
                Generate
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {KPIS.map((k) => (
                <div key={k.label} className="rounded-xl border border-border bg-background p-2.5">
                  <p className="text-[10px] text-muted-foreground">{k.label}</p>
                  <p className="font-display text-lg font-semibold leading-tight">{k.value}</p>
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-border bg-background p-3">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-[hsl(330_70%_60%)]/12 px-1.5 py-0.5 text-[10px] font-medium text-[hsl(330_60%_45%)]">
                  Instagram
                </span>
                <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                  Generated
                </span>
                <span className="ml-auto text-[10px] text-muted-foreground">Tue 09:30</span>
              </div>
              <p className="mt-2 text-[12px] font-medium leading-snug">
                Three ways to brew better coffee at home
              </p>
              <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                Hook, caption, hashtags and a visual brief — drafted from the brand profile, ready for review.
              </p>
              <div className="mt-2.5 flex gap-1">
                {["#coffee", "#slowmorning", "#brewguide"].map((t) => (
                  <span key={t} className="rounded-full bg-muted px-1.5 py-0.5 text-[9px] text-muted-foreground">
                    {t}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-dashed border-border p-2.5">
              <span className="grid size-6 place-items-center rounded-md bg-accent text-[10px] font-semibold text-accent-foreground">
                AI
              </span>
              <p className="text-[10px] leading-snug text-muted-foreground">
                3 drafts are unscheduled. Add them to the calendar this week?
              </p>
            </div>
          </div>
        </div>
      </div>
      <p className="mt-3 text-center text-[11px] text-muted-foreground">
        Illustrative interface with sample data — not live customer results.
      </p>
    </div>
  );
}
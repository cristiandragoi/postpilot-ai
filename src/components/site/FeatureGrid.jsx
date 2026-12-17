import {
  CalendarDays,
  FileText,
  Fingerprint,
  Gauge,
  Megaphone,
  Sparkles,
} from "lucide-react";

export const FEATURES = [
  {
    icon: Sparkles,
    title: "AI Content Studio",
    body: "Brief the studio once — platform, format, tone, audience, length — and get several structured drafts with hooks, captions, hashtags and visual direction.",
  },
  {
    icon: Fingerprint,
    title: "Brand profiles as context",
    body: "Tone of voice, content pillars, keywords, restricted topics and CTAs live on the brand. Every generation is grounded in the brand you pick.",
  },
  {
    icon: CalendarDays,
    title: "One content calendar",
    body: "Month, week, day and list views with brand, platform, campaign and status filters. Move a draft to a date in a couple of clicks.",
  },
  {
    icon: FileText,
    title: "Drafts and versions",
    body: "Nothing is lost in a chat window. Every draft is stored, editable, duplicable and exportable, with a controlled status from idea to published.",
  },
  {
    icon: Megaphone,
    title: "Campaigns",
    body: "Group content under a campaign with an objective and a window, so you can see what a push actually contains before it goes out.",
  },
  {
    icon: Gauge,
    title: "Usage-aware by design",
    body: "AI generations are counted server-side against your plan, so costs stay predictable and limits can't be bypassed from the browser.",
  },
];

export default function FeatureGrid({ items = FEATURES }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((f) => (
        <div
          key={f.title}
          className="group rounded-2xl border border-border bg-card p-6 transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5"
        >
          <span className="grid size-10 place-items-center rounded-xl bg-accent text-accent-foreground transition-colors group-hover:bg-primary group-hover:text-primary-foreground">
            <f.icon className="size-[18px]" />
          </span>
          <h3 className="mt-4 font-display text-[15px] font-semibold">{f.title}</h3>
          <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">{f.body}</p>
        </div>
      ))}
    </div>
  );
}
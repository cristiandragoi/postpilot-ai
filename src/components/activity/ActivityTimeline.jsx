import { Link } from "@tanstack/react-router";
import {
  Activity,
  AlertTriangle,
  Building2,
  CalendarDays,
  CheckCircle2,
  Lightbulb,
  Megaphone,
  PenTool,
  Search,
  Sparkles,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatTime } from "@/lib/content-text";
import { cn } from "@/lib/utils";
import { LOCALE_TAGS } from "@/i18n";
import { useI18n } from "@/i18n/LanguageProvider";

const TYPE_ICON = {
  ai: Sparkles,
  command: Sparkles,
  content: PenTool,
  calendar: CalendarDays,
  campaign: Megaphone,
  brand: Building2,
  research: TrendingUp,
  idea: Lightbulb,
  status: CheckCircle2,
  usage: AlertTriangle,
  workspace: Activity,
};

const STATUS_STYLE = {
  success: "border-[hsl(150_45%_82%)] bg-[hsl(150_55%_94%)] text-[hsl(155_65%_26%)] dark:border-[hsl(155_35%_28%)] dark:bg-[hsl(155_40%_16%)] dark:text-[hsl(150_60%_76%)]",
  failed: "border-[hsl(0_70%_88%)] bg-[hsl(0_80%_96%)] text-[hsl(0_65%_40%)] dark:border-[hsl(0_40%_30%)] dark:bg-[hsl(0_40%_18%)] dark:text-[hsl(0_80%_80%)]",
  warning: "border-[hsl(43_85%_82%)] bg-[hsl(43_95%_94%)] text-[hsl(35_85%_32%)] dark:border-[hsl(35_45%_30%)] dark:bg-[hsl(35_50%_18%)] dark:text-[hsl(43_95%_78%)]",
};

const LINK_FOR_TYPE = {
  research: "/research",
  idea: "/ideas",
  campaign: "/campaigns",
  calendar: "/calendar",
  brand: "/brands",
  command: "/command",
  content: "/drafts",
  status: "/drafts",
  ai: "/drafts",
};

function dayKey(iso, timezone) {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(new Date(iso));
  } catch {
    return (iso ?? "").slice(0, 10);
  }
}

export default function ActivityTimeline({ events, timezone }) {
  const { t, language } = useI18n();

  const dayLabel = (day) => {
    try {
      return new Intl.DateTimeFormat(LOCALE_TAGS[language] ?? "en-GB", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      }).format(new Date(`${day}T12:00:00Z`));
    } catch {
      return day;
    }
  };

  if (!events.length) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-card/50 px-6 py-14 text-center">
        <Activity className="mx-auto size-5 text-muted-foreground" />
        <p className="mt-3 font-display text-sm font-semibold">{t("activity.empty.title")}</p>
        <p className="mt-1 text-[12.5px] text-muted-foreground">{t("activity.empty.body")}</p>
      </div>
    );
  }

  const groups = events.reduce((acc, event) => {
    const key = dayKey(event.created_date, timezone);
    (acc[key] = acc[key] ?? []).push(event);
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      {Object.entries(groups).map(([day, rows]) => (
        <div key={day}>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            {dayLabel(day)}
          </p>
          <div className="space-y-1.5">
            {rows.map((event) => {
              const Icon = TYPE_ICON[event.type] ?? Activity;
              const failed = event.status === "failed";
              const to = LINK_FOR_TYPE[event.type];
              const body = (
                <>
                  <span
                    className={cn(
                      "mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg",
                      failed ? "bg-destructive/10 text-destructive" : "bg-accent text-accent-foreground",
                    )}
                  >
                    <Icon className="size-3.5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] leading-snug">{event.description}</span>
                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10.5px] text-muted-foreground">
                      <span>{formatTime(event.created_date, timezone)}</span>
                      {event.actor_email && <span>· {event.actor_email}</span>}
                      {event.brand_name && <span>· {event.brand_name}</span>}
                    </span>
                  </span>
                  <Badge
                    variant="outline"
                    className={cn(
                      "shrink-0 rounded-full border px-1.5 py-0 text-[9px] font-medium",
                      STATUS_STYLE[event.status] ?? STATUS_STYLE.success,
                    )}
                  >
                    {failed ? (
                      <span className="flex items-center gap-0.5">
                        <XCircle className="size-2.5" /> {t("status.failed")}
                      </span>
                    ) : (
                      event.status
                    )}
                  </Badge>
                </>
              );

              return to ? (
                <Link
                  key={event.id}
                  to={to}
                  className="flex items-start gap-2.5 rounded-lg border border-border bg-card px-3 py-2.5 transition-colors hover:bg-muted/60"
                >
                  {body}
                </Link>
              ) : (
                <div key={event.id} className="flex items-start gap-2.5 rounded-lg border border-border bg-card px-3 py-2.5">
                  {body}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
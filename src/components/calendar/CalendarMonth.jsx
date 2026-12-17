import { useMemo } from "react";
import { addDays, endOfWeek, format, isSameMonth, isToday, startOfMonth, startOfWeek } from "date-fns";
import { formatTime } from "@/lib/content-text";
import { useI18n } from "@/i18n/LanguageProvider";
import { LOCALE_TAGS } from "@/i18n";

/** Weekday labels come from Intl for the current interface language (Monday first). */
function weekdayLabels(language) {
  const formatter = new Intl.DateTimeFormat(LOCALE_TAGS[language] ?? "en-GB", { weekday: "short" });
  return Array.from({ length: 7 }, (_, i) => formatter.format(new Date(Date.UTC(2024, 0, 1 + i))));
}

function dayKey(iso, timeZone) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

export default function CalendarMonth({ cursor, items, onSelectDay, timezone }) {
  const { language } = useI18n();
  const weekdays = useMemo(() => weekdayLabels(language), [language]);
  const start = startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 });
  const end = endOfWeek(startOfMonth(cursor), { weekStartsOn: 1 });

  const days = [];
  let day = start;
  while (day <= end) {
    days.push(day);
    day = addDays(day, 1);
  }

  const byDay = {};
  for (const item of items) {
    if (!item.scheduled_for) continue;
    const key = dayKey(item.scheduled_for, timezone);
    (byDay[key] ??= []).push(item);
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="grid grid-cols-7 border-b border-border bg-muted/40">
        {weekdays.map((d, index) => (
          <div
            key={index}
            className="px-2 py-2 text-center text-[10px] font-semibold uppercase tracking-wider text-muted-foreground"
          >
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((d) => {
          const key = format(d, "yyyy-MM-dd");
          const entries = byDay[key] ?? [];
          const outside = !isSameMonth(d, cursor);
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectDay(d)}
              className={`min-h-[104px] border-b border-r border-border p-1.5 text-left align-top transition-colors hover:bg-muted/40 ${
                outside ? "bg-muted/20" : ""
              }`}
            >
              <span
                className={`inline-flex size-6 items-center justify-center rounded-full text-[11px] font-medium ${
                  isToday(d) ? "bg-primary text-primary-foreground" : outside ? "text-muted-foreground/60" : "text-foreground"
                }`}
              >
                {format(d, "d")}
              </span>
              <span className="mt-1 block space-y-1">
                {entries.slice(0, 2).map((item) => (
                  <span
                    key={item.id}
                    className="block truncate rounded bg-accent px-1.5 py-0.5 text-[10px] leading-tight text-accent-foreground"
                  >
                    {formatTime(item.scheduled_for, timezone)} {item.title}
                  </span>
                ))}
                {entries.length > 2 && (
                  <span className="block px-1 text-[10px] text-muted-foreground">
                    +{entries.length - 2} more
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
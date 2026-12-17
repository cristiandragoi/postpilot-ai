import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  addDays,
  addMonths,
  addWeeks,
  endOfDay,
  endOfMonth,
  endOfWeek,
  format,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
  subWeeks,
} from "date-fns";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import PageHeader from "@/components/app/PageHeader";
import StatusBadge from "@/components/app/StatusBadge";
import CalendarMonth from "@/components/calendar/CalendarMonth";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { listBrands, listContent } from "@/lib/server-fns";
import { formatDateTime, formatTime } from "@/lib/content-text";
import { useFormat } from "@/i18n/useFormat";
import { useTranslation } from "@/i18n/LanguageProvider";
import { PLATFORMS, STATUSES, platformLabel } from "@/lib/content-meta";

export const Route = createFileRoute("/_authed/calendar")({
  validateSearch: (search) => ({
    view: ["month", "week", "day", "list"].includes(search.view) ? search.view : "month",
    status: typeof search.status === "string" ? search.status : undefined,
  }),
  head: () => ({ meta: [{ title: "Content calendar — PostPilot" }] }),
  component: CalendarPage,
});

function CalendarPage() {
  const { workspace, loading } = useWorkspace();
  const { view, status } = Route.useSearch();
  const navigate = useNavigate();
  const [cursor, setCursor] = useState(() => new Date());
  const [brand, setBrand] = useState("all");
  const [platform, setPlatform] = useState("all");
  const [statusFilter, setStatusFilter] = useState(status ?? "all");
  const [brands, setBrands] = useState([]);
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");

  const t = useTranslation();
  const tz = workspace?.timezone ?? "Europe/Berlin";

  useEffect(() => {
    if (!workspace?.id) return;
    listBrands({ data: { workspace_id: workspace.id } }).then(setBrands).catch(() => {});
  }, [workspace?.id]);

  useEffect(() => {
    if (!workspace?.id) return;
    let alive = true;

    let from;
    let to;
    if (view === "month") {
      from = startOfWeek(startOfMonth(cursor), { weekStartsOn: 1 });
      to = endOfWeek(endOfMonth(cursor), { weekStartsOn: 1 });
    } else if (view === "week") {
      from = startOfWeek(cursor, { weekStartsOn: 1 });
      to = endOfWeek(cursor, { weekStartsOn: 1 });
    } else if (view === "day") {
      from = startOfDay(cursor);
      to = endOfDay(cursor);
    }

    listContent({
      data: {
        workspace_id: workspace.id,
        brand_id: brand === "all" ? undefined : brand,
        platform: platform === "all" ? undefined : platform,
        status: statusFilter === "all" ? undefined : statusFilter,
        from: from?.toISOString(),
        to: to?.toISOString(),
        sort: view === "list" ? "-created_date" : "scheduled_for",
        limit: 300,
      },
    })
      .then((rows) => alive && setItems(rows))
      .catch((e) => alive && setError(e?.message ?? t("calendar.loadError")));

    return () => {
      alive = false;
    };
  }, [workspace?.id, view, cursor, brand, platform, statusFilter]);

  const fmt = useFormat();
  const shift = (dir) => {
    if (view === "month") setCursor((c) => (dir > 0 ? addMonths(c, 1) : subMonths(c, 1)));
    else if (view === "week") setCursor((c) => (dir > 0 ? addWeeks(c, 1) : subWeeks(c, 1)));
    else setCursor((c) => addDays(c, dir));
  };

  const label =
    view === "month"
      ? fmt.monthYear(cursor)
      : view === "week"
        ? `${fmt.date(startOfWeek(cursor, { weekStartsOn: 1 }))} – ${fmt.date(endOfWeek(cursor, { weekStartsOn: 1 }))}`
        : fmt.date(cursor, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  const setView = (next) =>
    navigate({ to: "/calendar", search: { view: next, status: statusFilter === "all" ? undefined : statusFilter } });

  const weekDays = Array.from({ length: 7 }).map((_, i) =>
    addDays(startOfWeek(cursor, { weekStartsOn: 1 }), i),
  );

  return (
    <div>
      <PageHeader
        title={t("calendar.title")}
        description={t("calendar.description", { timezone: tz })}
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => shift(-1)}
            aria-label={t("calendar.previous")}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            className="size-8"
            onClick={() => shift(1)}
            aria-label={t("calendar.next")}
          >
            <ChevronRight className="size-4" />
          </Button>
          <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => setCursor(new Date())}>
            {t("calendar.today")}
          </Button>
        </div>
        <p className="font-display text-sm font-semibold">{label}</p>

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <Select value={brand} onValueChange={setBrand}>
            <SelectTrigger className="h-8 w-[132px] text-[12px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("calendar.allBrands")}</SelectItem>
              {brands.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={platform} onValueChange={setPlatform}>
            <SelectTrigger className="h-8 w-[124px] text-[12px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("calendar.allPlatforms")}</SelectItem>
              {PLATFORMS.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-8 w-[136px] text-[12px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("calendar.allStatuses")}</SelectItem>
              {STATUSES.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {t(`statusLabel.${s.id}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Tabs value={view} onValueChange={setView}>
            <TabsList className="h-8">
              <TabsTrigger value="month" className="h-6 text-[11px]">
                {t("calendar.viewMonth")}
              </TabsTrigger>
              <TabsTrigger value="week" className="h-6 text-[11px]">
                {t("calendar.viewWeek")}
              </TabsTrigger>
              <TabsTrigger value="day" className="h-6 text-[11px]">
                {t("calendar.viewDay")}
              </TabsTrigger>
              <TabsTrigger value="list" className="h-6 text-[11px]">
                {t("calendar.viewList")}
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>

      {error && (
        <p className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
          {error}
        </p>
      )}

      {loading || items === null ? (
        <Skeleton className="h-[520px] rounded-2xl" />
      ) : view === "month" ? (
        <CalendarMonth
          cursor={cursor}
          items={items}
          timezone={tz}
          onSelectDay={(d) => {
            setCursor(d);
            setView("day");
          }}
        />
      ) : view === "week" ? (
        <div className="grid gap-2 sm:grid-cols-7">
          {weekDays.map((d) => {
            const key = format(d, "yyyy-MM-dd");
            const dayItems = items.filter(
              (i) =>
                i.scheduled_for &&
                new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(
                  new Date(i.scheduled_for),
                ) === key,
            );
            return (
              <div key={key} className="rounded-xl border border-border bg-card p-2">
                <p className="mb-1.5 text-[11px] font-semibold">
                  {fmt.weekday(d)} {fmt.date(d, { day: "numeric" })}
                </p>
                <div className="space-y-1.5">
                  {dayItems.length === 0 && <p className="text-[10px] text-muted-foreground">—</p>}
                  {dayItems.map((item) => (
                    <Link
                      key={item.id}
                      to="/content/$contentId"
                      params={{ contentId: item.id }}
                      className="block rounded bg-accent px-1.5 py-1 text-[10px] leading-tight text-accent-foreground hover:brightness-95"
                    >
                      <span className="block font-medium">{formatTime(item.scheduled_for, tz)}</span>
                      <span className="block truncate">{item.title}</span>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : view === "day" ? (
        <div className="rounded-2xl border border-border bg-card p-4">
          {items.length === 0 ? (
            <div className="py-14 text-center">
              <CalendarDays className="mx-auto size-5 text-muted-foreground" />
              <p className="mt-2 text-[13px] font-medium">{t("calendar.emptyDayTitle")}</p>
              <p className="mt-1 text-[12px] text-muted-foreground">{t("calendar.emptyDayBody")}</p>
            </div>
          ) : (
            <div className="space-y-2">
              {items.map((item) => (
                <Link
                  key={item.id}
                  to="/content/$contentId"
                  params={{ contentId: item.id }}
                  className="flex items-center gap-3 rounded-lg border border-border px-3 py-2.5 hover:bg-muted/50"
                >
                  <span className="w-12 shrink-0 text-[11px] font-medium text-muted-foreground">
                    {formatTime(item.scheduled_for, tz) || "—"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{item.title}</span>
                    <span className="block text-[11px] text-muted-foreground">{platformLabel(item.platform)}</span>
                  </span>
                  <StatusBadge status={item.status} />
                </Link>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="hidden grid-cols-[1fr_140px_120px_160px] gap-3 border-b border-border bg-muted/40 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground md:grid">
            <span>{t("calendar.colContent")}</span>
            <span>{t("calendar.colPlatform")}</span>
            <span>{t("calendar.colStatus")}</span>
            <span>{t("calendar.colScheduled")}</span>
          </div>
          {items.length === 0 ? (
            <p className="px-4 py-10 text-center text-[12px] text-muted-foreground">
              {t("calendar.noMatches")}
            </p>
          ) : (
            items.map((item) => (
              <Link
                key={item.id}
                to="/content/$contentId"
                params={{ contentId: item.id }}
                className="grid grid-cols-1 gap-1 border-b border-border px-4 py-3 last:border-0 hover:bg-muted/40 md:grid-cols-[1fr_140px_120px_160px] md:items-center md:gap-3"
              >
                <span className="truncate text-[13px] font-medium">{item.title}</span>
                <span className="text-[12px] text-muted-foreground">{platformLabel(item.platform)}</span>
                <div>
                  <StatusBadge status={item.status} />
                </div>
                <span className="text-[11px] text-muted-foreground">
                  {item.scheduled_for ? formatDateTime(item.scheduled_for, tz) : t("calendar.notScheduled")}
                </span>
              </Link>
            ))
          )}
        </div>
      )}
    </div>
  );
}
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  FileText,
  Megaphone,
  Sparkles,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import PageHeader from "@/components/app/PageHeader";
import StatusBadge from "@/components/app/StatusBadge";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { getDashboard } from "@/lib/server-fns";
import { platformLabel } from "@/lib/content-meta";
import { useTranslation } from "@/i18n/LanguageProvider";
import { useFormat } from "@/i18n/useFormat";

export const Route = createFileRoute("/_authed/dashboard")({
  head: () => ({ meta: [{ title: "Overview — PostPilot" }] }),
  component: DashboardPage,
});

const ACTION_KEYS = {
  "workspace.created": "dash.action.workspaceCreated",
  "workspace.updated": "dash.action.workspaceUpdated",
  "brand.created": "dash.action.brandCreated",
  "brand.updated": "dash.action.brandUpdated",
  "brand.deleted": "dash.action.brandDeleted",
  "campaign.created": "dash.action.campaignCreated",
  "content.generated": "dash.action.contentGenerated",
  "content.updated": "dash.action.contentUpdated",
  "content.regenerated": "dash.action.contentRegenerated",
  "content.deleted": "dash.action.contentDeleted",
};

const camel = (value) => value.replace(/_([a-z])/g, (_, c) => c.toUpperCase());

/** Audit actions are machine identifiers; only their label is translated. */
function actionLabel(t, action) {
  const key = ACTION_KEYS[action];
  if (key) return t(key);
  if (action.startsWith("content.status.")) {
    return t("dash.action.status", { status: t(`status.${camel(action.slice(15))}`) });
  }
  return action.replace(/_/g, " ");
}

function Metric({ label, value, hint, accent = false }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className={`mt-1.5 font-display text-2xl font-semibold leading-none ${accent ? "text-primary" : ""}`}>
        {value}
      </p>
      {hint && <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">{hint}</p>}
    </div>
  );
}

function DashboardPage() {
  const t = useTranslation();
  const format = useFormat();
  const { workspace, loading } = useWorkspace();
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!workspace?.id) return;
    let alive = true;
    getDashboard({ data: { workspace_id: workspace.id, days } })
      .then((res) => alive && setData(res))
      .catch((e) => alive && setError(e?.message ?? t("dash.loadError")));
    return () => {
      alive = false;
    };
  }, [workspace?.id, days, t]);

  if (loading || (!data && !error)) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-9 w-64" />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-24 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="p-6 text-sm text-muted-foreground">{error}</CardContent>
      </Card>
    );
  }

  const s = data.byStatus;
  const drafts = s.draft + s.generated + s.idea;
  const suggestions = [];
  if (data.brandCount === 0)
    suggestions.push({ text: t("dash.suggestion.brand"), to: "/brands", cta: t("dash.suggestion.brandCta") });
  if (drafts > 0)
    suggestions.push({ text: t("dash.suggestion.drafts"), to: "/drafts", cta: t("dash.suggestion.draftsCta") });
  if (data.upcoming.length === 0)
    suggestions.push({
      text: t("dash.suggestion.nothingScheduled"),
      to: "/calendar",
      cta: t("dash.suggestion.nothingScheduledCta"),
    });
  if (data.usage.used === 0)
    suggestions.push({ text: t("dash.suggestion.noAi"), to: "/studio", cta: t("dash.suggestion.noAiCta") });

  return (
    <div>
      <PageHeader
        title={t("dash.title")}
        description={t("dash.description")}
        actions={
          <Tabs value={String(days)} onValueChange={(v) => setDays(Number(v))}>
            <TabsList>
              <TabsTrigger value="7">7d</TabsTrigger>
              <TabsTrigger value="30">30d</TabsTrigger>
              <TabsTrigger value="90">90d</TabsTrigger>
            </TabsList>
          </Tabs>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Metric
          label={t("dash.contentCreated")}
          value={format.number(data.createdInRange)}
          hint={t("dash.contentCreatedHint", { days })}
          accent
        />
        <Metric label={t("dash.drafts")} value={format.number(drafts)} hint={t("dash.draftsHint")} />
        <Metric label={t("dash.scheduled")} value={format.number(s.scheduled)} hint={t("dash.scheduledHint")} />
        <Metric label={t("dash.delivered")} value={format.number(data.delivery.real)} hint={t("dash.deliveredHint")} />
        <Metric
          label={t("dash.simulated")}
          value={format.number(data.delivery.simulated)}
          hint={t("dash.simulatedHint")}
        />
        <Metric label={t("dash.connections")} value="0" hint={t("dash.connectionsHint")} />
        <Metric
          label={t("dash.campaigns")}
          value={format.number(data.activeCampaigns)}
          hint={t("dash.campaignsHint")}
        />
        <Metric
          label={t("dash.brands")}
          value={format.number(data.brandCount)}
          hint={t("dash.brandsHint", { plan: data.plan.name })}
        />
        <Metric
          label={t("dash.review")}
          value={format.number(s.review_required)}
          hint={t("dash.reviewHint")}
        />
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-baseline justify-between">
            <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{t("dash.aiUsage")}</p>
            <p className="text-[11px] text-muted-foreground">
              {t("dash.aiUsageValue", { used: format.number(data.usage.used), limit: format.number(data.usage.limit) })}
            </p>
          </div>
          <Progress value={Math.min(100, (data.usage.used / Math.max(1, data.usage.limit)) * 100)} className="mt-3 h-1.5" />
          <p className="mt-2 text-[11px] text-muted-foreground">{t("dash.usageReset")}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4">
          <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{t("dash.engagement")}</p>
          <p className="mt-1.5 font-display text-2xl font-semibold text-muted-foreground/50">—</p>
          <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">{t("dash.engagementEmpty")}</p>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-sm">{t("dash.upcoming")}</CardTitle>
            <Button asChild variant="ghost" size="sm" className="text-xs">
              <Link to="/calendar">
                {t("dash.calendarCta")} <ArrowRight className="ml-1 size-3" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.upcoming.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center">
                <CalendarDays className="mx-auto size-5 text-muted-foreground" />
                <p className="mt-2 text-[13px] font-medium">{t("dash.nothingScheduled")}</p>
                <p className="mt-1 text-[12px] text-muted-foreground">{t("dash.nothingScheduledBody")}</p>
              </div>
            ) : (
              data.upcoming.map((item) => (
                <Link
                  key={item.id}
                  to="/content/$contentId"
                  params={{ contentId: item.id }}
                  className="flex items-center gap-3 rounded-lg border border-border px-3 py-2.5 transition-colors hover:bg-muted/60"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-[10px] font-semibold text-accent-foreground">
                    {format.time(item.scheduled_for) || "—"}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium">{item.title}</span>
                    <span className="block text-[11px] text-muted-foreground">
                      {platformLabel(item.platform)} · {format.dateTime(item.scheduled_for)}
                    </span>
                  </span>
                  <StatusBadge status={item.status} />
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">{t("dash.recentActivity")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data.activity.length === 0 ? (
              <p className="py-6 text-center text-[12px] text-muted-foreground">{t("dash.noActivity")}</p>
            ) : (
              data.activity.map((row) => (
                <div key={row.id} className="flex gap-3">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary/60" />
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium leading-snug">{actionLabel(t, row.action)}</p>
                    <p className="truncate text-[11px] text-muted-foreground">
                      {row.detail || row.target_type} · {format.dateTime(row.created_date)}
                    </p>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Sparkles className="size-4 text-primary" />
            {t("dash.suggestedSteps")}
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2 sm:grid-cols-2">
          {suggestions.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">{t("dash.allGood")}</p>
          ) : (
            suggestions.map((s2) => (
              <div key={s2.text} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2.5">
                <p className="min-w-0 flex-1 text-[12.5px] leading-snug">{s2.text}</p>
                <Button asChild size="sm" variant="outline" className="shrink-0 text-xs">
                  <Link to={s2.to}>{s2.cta}</Link>
                </Button>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <p className="mt-4 flex items-center gap-1.5 text-[11px] text-muted-foreground">
        <FileText className="size-3" />
        {t("dash.figuresNote")}
        <Megaphone className="ml-2 size-3" />
        <Users className="size-3" />
      </p>
    </div>
  );
}
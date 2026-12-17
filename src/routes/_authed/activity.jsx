import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/app/PageHeader";
import ActivityTimeline from "@/components/activity/ActivityTimeline";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { listActivity } from "@/lib/activity-fns";
import { ACTIVITY_TYPES } from "@/lib/activity-map";
import { useTranslation } from "@/i18n/LanguageProvider";

export const Route = createFileRoute("/_authed/activity")({
  head: () => ({ meta: [{ title: "Activity Feed — PostPilot" }] }),
  component: ActivityPage,
});

function ActivityPage() {
  const t = useTranslation();
  const { workspace, loading: wsLoading } = useWorkspace();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [type, setType] = useState("all");
  const [brand, setBrand] = useState("all");
  const [actor, setActor] = useState("all");
  const [days, setDays] = useState("30");
  const [refreshKey, setRefreshKey] = useState(0);

  const workspaceId = workspace?.id;
  const timezone = workspace?.timezone ?? "Europe/Berlin";

  useEffect(() => {
    if (!workspaceId) return;
    let alive = true;
    setLoading(true);
    listActivity({
      data: {
        workspace_id: workspaceId,
        type: type === "all" ? undefined : type,
        brand_id: brand === "all" ? undefined : brand,
        actor_id: actor === "all" ? undefined : actor,
        days: Number(days),
      },
    })
      .then((res) => alive && setData(res))
      .catch((e) => alive && setError(e?.message ?? t("activity.loadError")))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [workspaceId, type, brand, actor, days, refreshKey, t]);

  if (wsLoading) return <Skeleton className="h-64 rounded-xl" />;

  const total = data?.events.length ?? 0;

  return (
    <div>
      <PageHeader
        title={t("activity.title")}
        description={t("activity.description")}
        actions={
          <Button size="sm" variant="outline" onClick={() => setRefreshKey((k) => k + 1)} className="gap-1.5" disabled={loading}>
            <RefreshCw className={loading ? "size-3.5 animate-spin" : "size-3.5"} />
            {t("common.refresh")}
          </Button>
        }
      />

      <Card className="mb-3 flex flex-wrap items-center gap-2 p-3">
        <Select value={type} onValueChange={setType}>
          <SelectTrigger className="h-8 w-[165px] text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("activity.allTypes")}</SelectItem>
            {ACTIVITY_TYPES.map((entry) => (
              <SelectItem key={entry.id} value={entry.id}>
                {t(`activity.type.${entry.id}`)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={brand} onValueChange={setBrand}>
          <SelectTrigger className="h-8 w-[160px] text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("activity.allBrands")}</SelectItem>
            {(data?.brands ?? []).map((b) => (
              <SelectItem key={b.id} value={b.id}>
                {b.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={actor} onValueChange={setActor}>
          <SelectTrigger className="h-8 w-[190px] text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("activity.allMembers")}</SelectItem>
            {(data?.actors ?? []).map((a) => (
              <SelectItem key={a.id || a.email} value={a.id || a.email}>
                {a.email}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={days} onValueChange={setDays}>
          <SelectTrigger className="h-8 w-[130px] text-xs">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="1">{t("activity.range.24h")}</SelectItem>
            <SelectItem value="7">{t("activity.range.7d")}</SelectItem>
            <SelectItem value="30">{t("activity.range.30d")}</SelectItem>
            <SelectItem value="90">{t("activity.range.90d")}</SelectItem>
          </SelectContent>
        </Select>

        <span className="ml-auto text-[11px] text-muted-foreground">
          {loading ? t("common.loading") : t("common.countItems", { count: total })}
        </span>
      </Card>

      {error ? (
        <Card className="p-6 text-[12.5px] text-destructive">{error}</Card>
      ) : loading ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-14 rounded-lg" />
          ))}
        </div>
      ) : (
        <ActivityTimeline events={data?.events ?? []} timezone={timezone} />
      )}
    </div>
  );
}
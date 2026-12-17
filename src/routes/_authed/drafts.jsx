import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { FileText, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/app/EmptyState";
import StatusBadge from "@/components/app/StatusBadge";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { listContent } from "@/lib/server-fns";
import { platformLabel } from "@/lib/content-meta";
import { useTranslation } from "@/i18n/LanguageProvider";
import { useFormat } from "@/i18n/useFormat";

export const Route = createFileRoute("/_authed/drafts")({
  head: () => ({ meta: [{ title: "Drafts — PostPilot" }] }),
  component: DraftsPage,
});

const FILTERS = {
  drafts: ["idea", "draft", "generated"],
  review: ["review_required"],
  approved: ["approved"],
  scheduled: ["scheduled"],
  published: ["published"],
  all: undefined,
};

function DraftsPage() {
  const t = useTranslation();
  const format = useFormat();
  const { workspace, loading } = useWorkspace();
  const [tab, setTab] = useState("drafts");
  const [search, setSearch] = useState("");
  const [items, setItems] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!workspace?.id) return;
    let alive = true;
    const timer = setTimeout(() => {
      listContent({
        data: {
          workspace_id: workspace.id,
          statuses: FILTERS[tab],
          search: search.trim() || undefined,
          limit: 200,
        },
      })
        .then((rows) => alive && setItems(rows))
        .catch((e) => alive && setError(e?.message ?? t("drafts.loadError")));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [workspace?.id, tab, search, t]);

  return (
    <div>
      <PageHeader
        title={t("drafts.title")}
        description={t("drafts.description")}
        actions={
          <Button asChild size="sm" className="rounded-full">
            <Link to="/studio">
              <Plus className="mr-1 size-3.5" />
              {t("app.newContent")}
            </Link>
          </Button>
        }
      />

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="flex-wrap">
            <TabsTrigger value="drafts">{t("drafts.tab.drafts")}</TabsTrigger>
            <TabsTrigger value="review">{t("drafts.tab.review")}</TabsTrigger>
            <TabsTrigger value="approved">{t("drafts.tab.approved")}</TabsTrigger>
            <TabsTrigger value="scheduled">{t("drafts.tab.scheduled")}</TabsTrigger>
            <TabsTrigger value="published">{t("drafts.tab.published")}</TabsTrigger>
            <TabsTrigger value="all">{t("drafts.tab.all")}</TabsTrigger>
          </TabsList>
        </Tabs>
        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("drafts.search")}
            className="h-9 pl-8 text-[13px]"
          />
        </div>
      </div>

      {error && (
        <p className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
          {error}
        </p>
      )}

      {items === null ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 rounded-xl" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={FileText}
          title={t("drafts.empty.title")}
          body={t("drafts.empty.body")}
          action={
            <Button asChild>
              <Link to="/studio">{t("drafts.empty.cta")}</Link>
            </Button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="hidden grid-cols-[1fr_130px_120px_150px] gap-3 border-b border-border bg-muted/40 px-4 py-2.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground md:grid">
            <span>{t("drafts.col.content")}</span>
            <span>{t("drafts.col.brand")}</span>
            <span>{t("drafts.col.status")}</span>
            <span>{t("drafts.col.scheduled")}</span>
          </div>
          {items.map((item) => (
            <Link
              key={item.id}
              to="/content/$contentId"
              params={{ contentId: item.id }}
              className="grid grid-cols-1 gap-1 border-b border-border px-4 py-3 transition-colors last:border-0 hover:bg-muted/40 md:grid-cols-[1fr_130px_120px_150px] md:items-center md:gap-3"
            >
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium">{item.title}</p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {platformLabel(item.platform)} · v{item.version ?? 1} ·{" "}
                  {t("drafts.updated", { date: format.dateTime(item.updated_date) })}
                </p>
              </div>
              <p className="truncate text-[12px] text-muted-foreground">{item.brand_name || "—"}</p>
              <div>
                <StatusBadge status={item.status} />
              </div>
              <p className="text-[11px] text-muted-foreground">
                {item.scheduled_for ? format.dateTime(item.scheduled_for) : t("drafts.notScheduled")}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
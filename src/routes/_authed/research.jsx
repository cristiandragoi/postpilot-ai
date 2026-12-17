import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Download, Loader2, Plus, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/app/EmptyState";
import ResearchForm from "@/components/research/ResearchForm";
import FindingCard from "@/components/research/FindingCard";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { listBrands, getUsage } from "@/lib/server-fns";
import { useTranslation } from "@/i18n/LanguageProvider";
import {
  listProjects,
  createProject,
  runResearch,
  getProject,
  deleteProject,
  toggleFindingSaved,
  convertFindingToIdea,
  convertFindingToContent,
  validateProjectSources,
} from "@/lib/research-fns";
import { researchPlatformLabel } from "@/lib/research-meta";
import { RESEARCH_FILTERS, RESEARCH_STATUS_KEYS, RESEARCH_RANGE_KEYS } from "@/components/research/research-presentation";
import { formatDateTime } from "@/lib/content-text";

export const Route = createFileRoute("/_authed/research")({
  head: () => ({ meta: [{ title: "Viral Content Research — PostPilot" }] }),
  component: ResearchPage,
});

const STATUS_TONE = {
  draft: "border-border bg-muted text-muted-foreground",
  running: "border-[hsl(214_80%_88%)] bg-[hsl(214_90%_96%)] text-[hsl(214_80%_38%)] dark:border-[hsl(214_50%_30%)] dark:bg-[hsl(214_60%_18%)] dark:text-[hsl(214_90%_80%)]",
  completed: "border-[hsl(150_45%_82%)] bg-[hsl(150_55%_94%)] text-[hsl(155_65%_26%)] dark:border-[hsl(155_35%_28%)] dark:bg-[hsl(155_40%_16%)] dark:text-[hsl(150_60%_76%)]",
  failed: "border-[hsl(0_70%_88%)] bg-[hsl(0_80%_96%)] text-[hsl(0_65%_40%)] dark:border-[hsl(0_40%_30%)] dark:bg-[hsl(0_40%_18%)] dark:text-[hsl(0_80%_80%)]",
};

const rangeLabel = (t, value) => {
  const key = RESEARCH_RANGE_KEYS[value];
  return key ? t(key) : value;
};

function ResearchPage() {
  const t = useTranslation();
  const { workspace, loading: wsLoading } = useWorkspace();
  const navigate = useNavigate();
  const [projects, setProjects] = useState([]);
  const [brands, setBrands] = useState([]);
  const [usage, setUsage] = useState(null);
  const [activeId, setActiveId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [findingBusy, setFindingBusy] = useState(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");

  const workspaceId = workspace?.id;

  const refreshProjects = useCallback(async () => {
    if (!workspaceId) return;
    const rows = await listProjects({ data: { workspace_id: workspaceId } });
    setProjects(rows);
    return rows;
  }, [workspaceId]);

  useEffect(() => {
    if (!workspaceId) return;
    let alive = true;
    setLoading(true);
    Promise.all([
      listProjects({ data: { workspace_id: workspaceId } }),
      listBrands({ data: { workspace_id: workspaceId } }),
      getUsage({ data: { workspace_id: workspaceId } }),
    ])
      .then(([rows, brandRows, usageRow]) => {
        if (!alive) return;
        setProjects(rows);
        setBrands(brandRows);
        setUsage(usageRow);
      })
      .catch((e) => alive && setError(e?.message ?? "Could not load research"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [workspaceId]);

  const open = async (id) => {
    setActiveId(id);
    setDetail(null);
    setFilter("all");
    try {
      const data = await getProject({ data: { workspace_id: workspaceId, id } });
      setDetail(data);
    } catch (e) {
      setError(e?.message ?? "Could not open that research project");
    }
  };

  const run = async (values) => {
    setBusy(true);
    setError("");
    try {
      const project = await createProject({ data: { workspace_id: workspaceId, ...values } });
      const res = await runResearch({ data: { workspace_id: workspaceId, project_id: project.id } });
      setProjects((prev) => [res.project, ...prev.filter((p) => p.id !== res.project.id)]);
      setDetail({ project: res.project, findings: res.findings });
      setActiveId(res.project.id);
      setFormOpen(false);
      if (res.usage) setUsage((u) => ({ ...(u ?? {}), used: res.usage.used, limit: res.usage.limit }));
      toast.success(`${res.findings.length} findings saved`);
    } catch (e) {
      setError(e?.message ?? "The research could not be completed");
      await refreshProjects();
    } finally {
      setBusy(false);
    }
  };

  const removeProject = async (project) => {
    setBusy(true);
    try {
      await deleteProject({ data: { workspace_id: workspaceId, id: project.id } });
      setProjects((prev) => prev.filter((p) => p.id !== project.id));
      if (activeId === project.id) {
        setActiveId(null);
        setDetail(null);
      }
    } catch (e) {
      toast.error(e?.message ?? "Could not delete the project");
    } finally {
      setBusy(false);
    }
  };

  const toggleSaved = async (finding) => {
    setFindingBusy(finding.id);
    try {
      const updated = await toggleFindingSaved({ data: { workspace_id: workspaceId, id: finding.id } });
      setDetail((d) => ({
        ...d,
        findings: d.findings.map((f) => (f.id === finding.id ? { ...f, saved: updated.saved } : f)),
      }));
    } catch (e) {
      toast.error(e?.message ?? "Could not bookmark that finding");
    } finally {
      setFindingBusy(null);
    }
  };

  const createIdea = async (finding) => {
    setFindingBusy(finding.id);
    try {
      const idea = await convertFindingToIdea({ data: { workspace_id: workspaceId, id: finding.id } });
      setDetail((d) => ({
        ...d,
        findings: d.findings.map((f) => (f.id === finding.id ? { ...f, idea_id: idea.id } : f)),
      }));
      toast.success("Saved to the Ideas board");
    } catch (e) {
      toast.error(e?.message ?? "Could not create the idea");
    } finally {
      setFindingBusy(null);
    }
  };

  const createContent = async (finding) => {
    setFindingBusy(finding.id);
    try {
      const res = await convertFindingToContent({ data: { workspace_id: workspaceId, id: finding.id } });
      if (res.usage) setUsage((u) => ({ ...(u ?? {}), used: res.usage.used, limit: res.usage.limit }));
      toast.success("Draft created");
      navigate({ to: "/content/$contentId", params: { contentId: res.item.id } });
    } catch (e) {
      toast.error(e?.message ?? "Could not create the draft");
    } finally {
      setFindingBusy(null);
    }
  };

  const checkSources = async () => {
    if (!detail || checking) return;
    setChecking(true);
    try {
      const res = await validateProjectSources({ data: { workspace_id: workspaceId, project_id: detail.project.id } });
      setDetail((d) => ({ ...d, findings: res.findings }));
      toast.success(
        `${res.counts.valid} well-formed · ${res.counts.invalid} invalid · ${res.counts.duplicates} duplicate reference${res.counts.duplicates === 1 ? "" : "s"}`,
      );
    } catch (e) {
      toast.error(e?.message ?? "Could not validate the links");
    } finally {
      setChecking(false);
    }
  };

  const exportProject = () => {
    if (!detail) return;
    const blob = new Blob([JSON.stringify(detail, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(detail.project.name || "research").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const findings = detail?.findings ?? [];
  const visible = findings.filter((f) =>
    filter === "all"
      ? true
      : filter === "saved"
        ? f.saved
        : filter === "sourced"
          ? f.evidence === "web_source"
          : filter === "checked"
            ? f.source_status === "valid"
            : f.evidence === filter,
  );

  if (wsLoading) return <Skeleton className="h-64 rounded-xl" />;

  return (
    <div>
      <PageHeader
        title={t("research.title")}
        description={t("research.description")}
        actions={
          <div className="flex items-center gap-2">
            {usage && (
              <span className="hidden text-[11px] text-muted-foreground sm:inline">
                {t("research.page.actionsLeft", { remaining: Math.max(0, usage.limit - usage.used), limit: usage.limit })}
              </span>
            )}
            <Button size="sm" onClick={() => setFormOpen((v) => !v)} className="gap-1.5">
              <Plus className="size-3.5" />
              {t("research.page.newResearch")}
            </Button>
          </div>
        }
      />

      {formOpen && (
        <div className="mb-4">
          <ResearchForm
            brands={brands}
            busy={busy}
            error={error}
            onSubmit={run}
            onCancel={() => {
              setFormOpen(false);
              setError("");
            }}
          />
        </div>
      )}

      {!formOpen && error && (
        <p className="mb-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
          {error}
        </p>
      )}

      <div className="grid gap-3 lg:grid-cols-[280px_1fr]">
        <Card className="h-fit overflow-hidden">
          <p className="border-b border-border px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            {t("research.page.history")}
          </p>
          <div className="scrollbar-thin max-h-[420px] overflow-y-auto p-2">
            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-14 rounded-lg" />
                ))}
              </div>
            ) : projects.length === 0 ? (
              <p className="px-2 py-6 text-center text-[12px] text-muted-foreground">
                {t("research.page.noProjects")}
              </p>
            ) : (
              projects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => open(p.id)}
                  className={`mb-1 block w-full rounded-lg px-2.5 py-2 text-left transition-colors ${
                    activeId === p.id ? "bg-accent" : "hover:bg-muted/70"
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium">{p.name}</span>
                    <Badge variant="outline" className={`shrink-0 rounded-full border px-1.5 py-0 text-[9px] ${STATUS_TONE[p.status] ?? STATUS_TONE.draft}`}>
                      {RESEARCH_STATUS_KEYS[p.status] ? t(RESEARCH_STATUS_KEYS[p.status]) : p.status}
                    </Badge>
                  </span>
                  <span className="mt-0.5 block truncate text-[10.5px] text-muted-foreground">
                    {researchPlatformLabel(t, p.platform)} ·{" "}
                    {p.mode === "live" ? t("research.page.liveWeb") : t("research.page.ideation")} ·{" "}
                    {t("research.page.findingsCount", { count: p.findings_count ?? 0 })}
                  </span>
                </button>
              ))
            )}
          </div>
        </Card>

        <div>
          {!detail ? (
            <EmptyState
              icon={RefreshCw}
              title={t("research.selectProject")}
              body={t("research.page.selectBody")}
              action={
                <Button size="sm" onClick={() => setFormOpen(true)} className="gap-1.5">
                  <Plus className="size-3.5" />
                  {t("research.page.startResearch")}
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              <Card className="p-4">
                <div className="flex flex-wrap items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display text-[15px] font-semibold">{detail.project.name}</h2>
                    <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                      {detail.project.niche} · {researchPlatformLabel(t, detail.project.platform)} ·{" "}
                      {detail.project.market || t("research.page.noMarket")} · {detail.project.date_range ? rangeLabel(t, detail.project.date_range) : t("research.page.recent")} ·{" "}
                      {detail.project.mode === "live" ? t("research.page.liveWebSearch") : t("research.page.ideation")} ·{" "}
                      {formatDateTime(detail.project.created_date, workspace?.timezone ?? "Europe/Berlin")}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={checkSources}
                      disabled={checking || !findings.some((f) => f.source_url)}
                      className="h-7 gap-1 px-2 text-[11px]"
                      aria-label={t("research.validateLabel")}
                      title={t("research.validateHint")}
                    >
                      {checking ? <Loader2 className="size-3 animate-spin" /> : <ShieldCheck className="size-3" />}
                      {t("research.page.validate")}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={exportProject}
                      className="h-7 gap-1 px-2 text-[11px]"
                      aria-label={t("research.page.exportLabel")}
                    >
                      <Download className="size-3" />
                      {t("research.page.export")}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => removeProject(detail.project)}
                      disabled={busy}
                      className="h-7 gap-1 px-2 text-[11px] text-destructive"
                      aria-label={t("research.page.deleteLabel")}
                    >
                      <Trash2 className="size-3" />
                      {t("research.page.delete")}
                    </Button>
                  </div>
                </div>

                {detail.project.summary && (
                  <p className="mt-2.5 rounded-lg bg-muted/60 px-3 py-2 text-[12.5px] leading-relaxed">{detail.project.summary}</p>
                )}
                {detail.project.error && (
                  <p className="mt-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
                    {detail.project.error}
                  </p>
                )}
                <p className="mt-2.5 text-[11px] leading-relaxed text-muted-foreground">
                  {t("research.page.disclaimer")}
                </p>
              </Card>

              <div className="flex flex-wrap gap-1.5" role="group" aria-label={t("research.filters.label")}>
                {RESEARCH_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                      filter === f.id ? "border-primary bg-accent text-accent-foreground" : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {t(f.labelKey)}
                  </button>
                ))}
              </div>

              {visible.length === 0 ? (
                <Card className="p-6 text-center text-[12.5px] text-muted-foreground">
                  {t("research.page.noMatch")}
                </Card>
              ) : (
                <div className="grid gap-2.5 xl:grid-cols-2">
                  {visible.map((finding) => (
                    <FindingCard
                      key={finding.id}
                      finding={finding}
                      busy={findingBusy === finding.id}
                      ideaId={finding.idea_id}
                      onToggleSaved={toggleSaved}
                      onCreateIdea={createIdea}
                      onCreateContent={createContent}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Info, Play, Rocket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/app/EmptyState";
import PublishingJobCard from "@/components/social/PublishingJobCard";
import QueuePostDialog from "@/components/social/QueuePostDialog";
import ReconcileDialog from "@/components/social/ReconcileDialog";
import RescheduleDialog from "@/components/social/RescheduleDialog";
import JobHistoryDialog from "@/components/social/JobHistoryDialog";
import OperationsSummary, { SchedulerStrip } from "@/components/social/OperationsSummary";
import PublishingFilters from "@/components/social/PublishingFilters";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { listBrands, listContent } from "@/lib/server-fns";
import { SIMULATED_PLATFORMS } from "@/lib/social/providers";
import {
  cancelPublishingJob,
  getPublishingOperations,
  listPublishingJobs,
  listSocialConnections,
  reconcilePublishingJob,
  reschedulePublishingJob,
  retryPublishingJob,
  runDuePublishingJobs,
  runPublishingJob,
  schedulePublish,
} from "@/lib/social-fns";
import { useTranslation } from "@/i18n/LanguageProvider";

export const Route = createFileRoute("/_authed/publishing")({
  head: () => ({ meta: [{ title: "Publishing Operations — PostPilot" }] }),
  component: PublishingOperationsPage,
});

const EMPTY_FILTERS = { status: "all", platform: "all", brand: "all", range: "all", search: "" };

/** Date filters are converted to UTC instants; the browser never sends a local string. */
function rangeBounds(range, now = new Date()) {
  const iso = (offsetMs) => new Date(now.getTime() + offsetMs).toISOString();
  if (range === "24h") return { from: iso(0), to: iso(24 * 3600_000) };
  if (range === "7d") return { from: iso(0), to: iso(7 * 86400_000) };
  if (range === "past") return { from: iso(-7 * 86400_000), to: iso(0) };
  return {};
}

function PublishingOperationsPage() {
  const t = useTranslation();
  const { workspace, loading } = useWorkspace();
  const [jobs, setJobs] = useState(null);
  const [operations, setOperations] = useState(null);
  const [contents, setContents] = useState([]);
  const [connections, setConnections] = useState([]);
  const [brands, setBrands] = useState([]);
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState("");
  const [drainBusy, setDrainBusy] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  const [queueBusy, setQueueBusy] = useState(false);
  const [queueError, setQueueError] = useState("");
  const [reconcileTarget, setReconcileTarget] = useState(null);
  const [reconcileBusy, setReconcileBusy] = useState(false);
  const [reconcileError, setReconcileError] = useState("");
  const [historyId, setHistoryId] = useState("");
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleBusy, setRescheduleBusy] = useState(false);
  const [rescheduleError, setRescheduleError] = useState("");

  const refresh = async (activeFilters = filters) => {
    if (!workspace?.id) return;
    const bounds = rangeBounds(activeFilters.range);
    const query = { workspace_id: workspace.id, limit: 150 };
    if (activeFilters.status !== "all") query.status = activeFilters.status;
    if (activeFilters.platform !== "all") query.platform = activeFilters.platform;
    if (activeFilters.brand !== "all") query.brand_id = activeFilters.brand;
    if (bounds.from) query.from = bounds.from;
    if (bounds.to) query.to = bounds.to;

    const [jobRows, contentRows, connectionRows, brandRows, operationRows] = await Promise.all([
      listPublishingJobs({ data: query }),
      listContent({ data: { workspace_id: workspace.id, limit: 300 } }),
      listSocialConnections({ data: { workspace_id: workspace.id } }),
      listBrands({ data: { workspace_id: workspace.id } }),
      getPublishingOperations({ data: { workspace_id: workspace.id } }),
    ]);
    setJobs(jobRows);
    setContents(contentRows);
    setConnections(connectionRows);
    setBrands(brandRows);
    setOperations(operationRows);
  };

  useEffect(() => {
    refresh().catch((e) => setError(e?.message ?? t("publishing.loadError")));
  }, [workspace?.id]);

  const visible = useMemo(() => {
    const rows = jobs ?? [];
    const term = filters.search.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter(
      (job) =>
        String(job.content_title ?? "").toLowerCase().includes(term) ||
        String(job.connection_name ?? "").toLowerCase().includes(term),
    );
  }, [jobs, filters.search]);

  async function applyFilters(next) {
    setFilters(next);
    setError("");
    try {
      await refresh(next);
    } catch (err) {
      setError(err?.message ?? t("publishing.loadError"));
    }
  }

  async function queue(payload) {
    setQueueBusy(true);
    setQueueError("");
    try {
      await schedulePublish({ data: { workspace_id: workspace.id, ...payload } });
      setQueueOpen(false);
      setNotice(t("publishing.queuedNotice"));
      await refresh();
    } catch (err) {
      setQueueError(err?.message ?? t("publishing.queueError"));
    } finally {
      setQueueBusy(false);
    }
  }

  async function act(job, action, message) {
    setBusyId(job.id);
    setError("");
    setNotice("");
    try {
      await action({ data: { workspace_id: workspace.id, job_id: job.id } });
      setNotice(message);
      await refresh();
    } catch (err) {
      setError(err?.message ?? t("publishing.actionError"));
    } finally {
      setBusyId("");
    }
  }

  async function drain() {
    setDrainBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await runDuePublishingJobs({ data: { workspace_id: workspace.id, limit: 5 } });
      const ran = result.delivered.length;
      const skipped = result.skipped.length;
      if (!ran && !skipped) {
        setNotice(t("publishing.drainNothing"));
      } else {
        const base = ran === 1 ? t("publishing.drainRanOne") : t("publishing.drainRan", { count: ran });
        setNotice(`${base}${skipped ? t("publishing.drainSkipped", { count: skipped }) : ""}`);
      }
      await refresh();
    } catch (err) {
      setError(err?.message ?? t("publishing.actionError"));
    } finally {
      setDrainBusy(false);
    }
  }

  async function resolve(payload) {
    if (!reconcileTarget) return;
    setReconcileBusy(true);
    setReconcileError("");
    try {
      await reconcilePublishingJob({ data: { workspace_id: workspace.id, job_id: reconcileTarget.id, ...payload } });
      setReconcileTarget(null);
      setNotice(t("publishing.reconcileNotice"));
      await refresh();
    } catch (err) {
      setReconcileError(err?.message ?? t("publishing.reconcileError"));
    } finally {
      setReconcileBusy(false);
    }
  }

  async function reschedule(payload) {
    if (!rescheduleTarget) return;
    setRescheduleBusy(true);
    setRescheduleError("");
    try {
      await reschedulePublishingJob({
        data: { workspace_id: workspace.id, job_id: rescheduleTarget.id, ...payload },
      });
      setRescheduleTarget(null);
      setNotice(t("publishing.rescheduleNotice"));
      await refresh();
    } catch (err) {
      setRescheduleError(err?.message ?? t("publishing.rescheduleError"));
    } finally {
      setRescheduleBusy(false);
    }
  }

  if (loading || jobs === null) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-56 rounded-2xl" />
        ))}
      </div>
    );
  }

  const connectedAccounts = connections.filter((c) => c.status === "connected");

  return (
    <div>
      <PageHeader
        title={t("publishing.title")}
        description={t("publishing.subtitle")}
        actions={
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" className="rounded-full" onClick={drain} disabled={drainBusy}>
              <Play className="mr-1 size-3.5" />
              {drainBusy ? t("publishing.running") : t("publishing.runDue")}
            </Button>
            <Button size="sm" className="rounded-full" onClick={() => setQueueOpen(true)} disabled={!connectedAccounts.length}>
              <Rocket className="mr-1 size-3.5" />
              {t("publishing.queuePost")}
            </Button>
          </div>
        }
      />

      <OperationsSummary summary={operations?.summary} connections={operations?.connections} />
      <SchedulerStrip scheduler={operations?.scheduler} onRun={drain} busy={drainBusy} />

      {!connectedAccounts.length && (
        <div className="mb-6 flex items-start gap-2 rounded-xl border border-primary/20 bg-accent/60 px-3.5 py-2.5 text-[12px] leading-relaxed text-accent-foreground">
          <Info className="mt-0.5 size-4 shrink-0" />
          <p>
            {t("publishing.noAccountNotice")}{" "}
            <Link to="/social" className="font-medium underline underline-offset-2">
              {t("publishing.connectLink")}
            </Link>{" "}
            {t("publishing.noAccountAfter")}
          </p>
        </div>
      )}

      {notice && <p className="mb-4 rounded-lg border border-border bg-muted/60 px-3 py-2 text-[12px]">{notice}</p>}
      {error && (
        <p className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
          {error}
        </p>
      )}

      <PublishingFilters
        filters={filters}
        onChange={applyFilters}
        brands={brands}
        platforms={SIMULATED_PLATFORMS}
      />

      <p className="mb-4 text-[12px] text-muted-foreground">
        {t("publishing.shownSummary", { jobs: visible.length, accounts: connectedAccounts.length })}
      </p>

      {visible.length === 0 ? (
        <EmptyState
          icon={Rocket}
          title={jobs.length ? t("publishing.emptyFilteredTitle") : t("publishing.emptyQueueTitle")}
          body={jobs.length ? t("publishing.emptyFilteredBody") : t("publishing.emptyQueueBody")}
          action={
            connectedAccounts.length ? <Button onClick={() => setQueueOpen(true)}>{t("publishing.queuePost")}</Button> : undefined
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((job) => (
            <PublishingJobCard
              key={job.id}
              job={job}
              busy={busyId === job.id}
              onRun={() => act(job, runPublishingJob, t("publishing.simulatedExecuted"))}
              onRetry={() => act(job, retryPublishingJob, t("publishing.retryQueued"))}
              onCancel={() => act(job, cancelPublishingJob, t("publishing.cancelledNotice"))}
              onHistory={() => setHistoryId(job.id)}
              onReconcile={() => {
                setReconcileError("");
                setReconcileTarget(job);
              }}
              onReschedule={() => {
                setRescheduleError("");
                setRescheduleTarget(job);
              }}
            />
          ))}
        </div>
      )}

      <QueuePostDialog
        open={queueOpen}
        onOpenChange={setQueueOpen}
        contents={contents}
        connections={connections}
        onSubmit={queue}
        busy={queueBusy}
        error={queueError}
      />

      <ReconcileDialog
        open={!!reconcileTarget}
        onOpenChange={(open) => !open && setReconcileTarget(null)}
        job={reconcileTarget}
        onSubmit={resolve}
        busy={reconcileBusy}
        error={reconcileError}
      />

      <RescheduleDialog
        open={!!rescheduleTarget}
        onOpenChange={(open) => !open && setRescheduleTarget(null)}
        job={rescheduleTarget}
        onSubmit={reschedule}
        busy={rescheduleBusy}
        error={rescheduleError}
      />

      <JobHistoryDialog
        open={!!historyId}
        onOpenChange={(open) => !open && setHistoryId("")}
        workspaceId={workspace.id}
        jobId={historyId}
      />
    </div>
  );
}
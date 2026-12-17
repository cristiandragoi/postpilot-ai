import { Link } from "@tanstack/react-router";
import { Ban, CalendarClock, History, Play, RotateCcw, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import StatusPill from "./StatusPill";
import {
  canCancelJob,
  canRescheduleJob,
  canRetryJob,
  canRunJob,
  jobStatusMeta,
  needsReconciliation,
  needsReschedule,
} from "@/lib/social/lifecycle";
import { formatWhen } from "@/lib/social/format";
import { platformLabel } from "@/lib/content-meta";
import { useTranslation } from "@/i18n/LanguageProvider";

export default function PublishingJobCard({ job, busy, onRun, onRetry, onCancel, onReconcile, onHistory, onReschedule }) {
  const t = useTranslation();
  const meta = jobStatusMeta(job.status);
  const statusKey = `publishing.jobStatus.${job.status}`;
  const errorKey = (id) => `publishing.errorClass.${id || "unknown"}`;

  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <Link
              to="/content/$contentId"
              params={{ contentId: job.content_id }}
              className="block truncate font-display text-sm font-semibold hover:underline"
            >
              {job.content_title || t("publishing.untitled")}
            </Link>
            <p className="mt-0.5 text-[11.5px] text-muted-foreground">
              {platformLabel(job.simulated_platform || job.content_platform)} ·{" "}
              {job.connection_name || t("publishing.unknownAccount")}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <StatusPill tone={meta.tone}>{t(statusKey)}</StatusPill>
            {job.mode === "simulation" && <StatusPill tone="gray">{t("publishing.simulation")}</StatusPill>}
          </div>
        </div>

        <p className="mt-2 text-[11.5px] text-muted-foreground">{t(`publishing.jobStatusDesc.${job.status}`)}</p>

        <dl className="mt-3 grid grid-cols-2 gap-3 border-t border-border pt-3 text-[11.5px]">
          <div>
            <dt className="text-muted-foreground">{t("publishing.scheduledFor")}</dt>
            <dd className="font-medium">{formatWhen(job.scheduled_for)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("publishing.publishBy")}</dt>
            <dd className="font-medium">
              {job.freshness_until ? formatWhen(job.freshness_until) : t("publishing.whenever")}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("publishing.approval")}</dt>
            <dd className="font-medium">
              {job.approval_fingerprint ? t("publishing.boundVersion") : t("publishing.notRecorded")}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("publishing.attempts")}</dt>
            <dd className="font-medium">
              {job.attempt_count} / {job.max_attempts}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("publishing.scenario")}</dt>
            <dd className="font-medium">{t(`publishing.scenario.${job.simulation_scenario || "success"}`)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("publishing.externalId")}</dt>
            <dd className="truncate font-mono text-[11px]">{job.external_post_id || "—"}</dd>
          </div>
        </dl>

        {job.error_message && (
          <p className="mt-3 rounded-lg border border-destructive/30 bg-destructive/5 px-2.5 py-1.5 text-[11.5px] text-destructive">
            <span className="font-medium">{t(errorKey(job.error_class))}:</span> {job.error_message}
          </p>
        )}

        {needsReschedule(job) && (
          <p className="mt-3 rounded-lg border border-[hsl(43_85%_82%)] bg-[hsl(43_95%_94%)] px-2.5 py-1.5 text-[11.5px] text-[hsl(35_85%_32%)] dark:border-[hsl(35_45%_30%)] dark:bg-[hsl(35_50%_18%)] dark:text-[hsl(43_95%_78%)]">
            {job.status === "expired" ? t("publishing.nothingSentExpired") : t("publishing.nothingSentApproval")}
          </p>
        )}

        {needsReconciliation(job) && (
          <p className="mt-3 rounded-lg border border-[hsl(43_85%_82%)] bg-[hsl(43_95%_94%)] px-2.5 py-1.5 text-[11.5px] text-[hsl(35_85%_32%)] dark:border-[hsl(35_45%_30%)] dark:bg-[hsl(35_50%_18%)] dark:text-[hsl(43_95%_78%)]">
            {t("publishing.retryBlocked")}
          </p>
        )}

        {job.attempts?.length > 0 && (
          <div className="mt-3 space-y-1">
            <p className="text-[11px] text-muted-foreground">{t("publishing.attemptHistory")}</p>
            {job.attempts.map((attempt) => (
              <div key={attempt.id} className="flex items-center justify-between rounded-md bg-muted/60 px-2 py-1 text-[11px]">
                <span>
                  #{attempt.attempt_number} · {t(`publishing.jobStatus.${attempt.status}`)}
                  {attempt.error_class && attempt.error_class !== "none" ? ` · ${t(errorKey(attempt.error_class))}` : ""}
                </span>
                <span className="text-muted-foreground">{formatWhen(attempt.finished_at || attempt.started_at)}</span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
          {canRunJob(job) && (
            <Button size="sm" className="h-7 text-[11px]" disabled={busy} onClick={onRun}>
              <Play className="mr-1 size-3" />
              {t("publishing.runSimulation")}
            </Button>
          )}
          {needsReconciliation(job) && (
            <Button size="sm" className="h-7 text-[11px]" disabled={busy} onClick={onReconcile}>
              <Scale className="mr-1 size-3" />
              {t("publishing.resolveDelivery")}
            </Button>
          )}
          {canRescheduleJob(job) && (
            <Button size="sm" variant="outline" className="h-7 text-[11px]" disabled={busy} onClick={onReschedule}>
              <CalendarClock className="mr-1 size-3" />
              {t("publishing.reschedule")}
            </Button>
          )}
          {canRetryJob(job) && (
            <Button size="sm" variant="outline" className="h-7 text-[11px]" disabled={busy} onClick={onRetry}>
              <RotateCcw className="mr-1 size-3" />
              {t("publishing.retry")}
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto h-7 text-[11px] text-muted-foreground"
            onClick={onHistory}
          >
            <History className="mr-1 size-3" />
            {t("publishing.history")}
          </Button>
          {canCancelJob(job) && (
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-[11px] text-muted-foreground"
              disabled={busy}
              onClick={onCancel}
            >
              <Ban className="mr-1 size-3" />
              {t("publishing.cancel")}
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
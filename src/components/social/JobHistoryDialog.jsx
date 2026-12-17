import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { formatWhen } from "@/lib/social/format";
import { getPublishingJob } from "@/lib/social-fns";
import { useTranslation } from "@/i18n/LanguageProvider";

/** Execution timeline for one job: every attempt, its outcome and its sanitized detail. */
export default function JobHistoryDialog({ open, onOpenChange, workspaceId, jobId }) {
  const t = useTranslation();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !jobId) return;
    setData(null);
    setError("");
    getPublishingJob({ data: { workspace_id: workspaceId, job_id: jobId } })
      .then(setData)
      .catch((err) => setError(err?.message ?? t("publishing.dialog.historyError")));
  }, [open, jobId, workspaceId]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-base">{t("publishing.dialog.historyTitle")}</DialogTitle>
          <DialogDescription className="text-[12px]">{t("publishing.dialog.historyDesc")}</DialogDescription>
        </DialogHeader>

        {error && <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">{error}</p>}
        {!data && !error && <Skeleton className="h-24 rounded-xl" />}

        {data && (
          <div className="space-y-3">
            <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-[11.5px]">
              <p className="font-medium">{data.content?.title || t("publishing.dialog.untitledContent")}</p>
              <p className="text-muted-foreground">
                {t(`publishing.jobStatus.${data.job.status}`)} ·{" "}
                {data.connection?.display_name || t("publishing.unknownAccount")} ·{" "}
                {data.job.external_post_id || t("publishing.dialog.noExternalId")}
              </p>
            </div>

            {data.attempts.length === 0 ? (
              <p className="text-[11.5px] text-muted-foreground">{t("publishing.dialog.noAttempts")}</p>
            ) : (
              <ol className="space-y-1.5">
                {data.attempts.map((attempt) => (
                  <li key={attempt.id} className="rounded-lg border border-border px-3 py-2 text-[11.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">
                        {t("publishing.dialog.attemptNumber", { count: attempt.attempt_number })} ·{" "}
                        {t(`publishing.dialog.attemptStatus.${attempt.status}`)}
                      </span>
                      <span className="text-muted-foreground">
                        {attempt.duration_ms ? `${attempt.duration_ms} ms` : "—"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-muted-foreground">
                      {formatWhen(attempt.started_at)} →{" "}
                      {attempt.finished_at ? formatWhen(attempt.finished_at) : t("publishing.dialog.attemptOpen")}
                    </p>
                    {attempt.error_class && attempt.error_class !== "none" && (
                      <p className="mt-1 text-destructive">
                        {t(`publishing.errorClass.${attempt.error_class}`)}: {attempt.error_message}
                      </p>
                    )}
                    {attempt.external_post_id && (
                      <p className="mt-1 font-mono text-[10.5px] text-muted-foreground">{attempt.external_post_id}</p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
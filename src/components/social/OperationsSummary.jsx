import { Link } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, Clock, Link2Off, ShieldAlert } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { useTranslation } from "@/i18n/LanguageProvider";

const TILES = [
  { key: "scheduled", labelKey: "publishing.tileScheduled", tone: "text-foreground" },
  { key: "due_now", labelKey: "publishing.tileDueNow", tone: "text-primary" },
  { key: "publishing", labelKey: "publishing.tilePublishing", tone: "text-primary" },
  { key: "published", labelKey: "publishing.tilePublished", tone: "text-[hsl(150_55%_32%)] dark:text-[hsl(150_55%_70%)]" },
  { key: "failed", labelKey: "publishing.tileFailed", tone: "text-destructive" },
  { key: "retry_scheduled", labelKey: "publishing.tileRetryScheduled", tone: "text-[hsl(35_85%_38%)] dark:text-[hsl(43_95%_72%)]" },
  {
    key: "awaiting_reconciliation",
    labelKey: "publishing.tileAwaitingReconciliation",
    tone: "text-[hsl(35_85%_38%)] dark:text-[hsl(43_95%_72%)]",
  },
  { key: "cancelled", labelKey: "publishing.tileCancelled", tone: "text-muted-foreground" },
];

export default function OperationsSummary({ summary, connections }) {
  const t = useTranslation();
  if (!summary) return null;
  const attention = connections?.attention ?? [];
  const expiring = connections?.expiring ?? [];

  return (
    <div className="mb-6 space-y-4">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-8">
        {TILES.map((tile) => (
          <div key={tile.key} className="rounded-xl border border-border bg-card px-3 py-2.5">
            <p className="text-[10.5px] uppercase tracking-wide text-muted-foreground">{t(tile.labelKey)}</p>
            <p className={`mt-1 font-display text-lg font-semibold tabular-nums ${tile.tone}`}>{summary[tile.key] ?? 0}</p>
          </div>
        ))}
      </div>

      {(attention.length > 0 || expiring.length > 0) && (
        <Card>
          <CardContent className="space-y-2 p-3.5">
            {attention.length > 0 && (
              <div className="flex items-start gap-2">
                <Link2Off className="mt-0.5 size-3.5 shrink-0 text-destructive" />
                <p className="text-[11.5px] leading-relaxed">
                  <span className="font-medium">
                    {attention.length === 1
                      ? t("publishing.attentionOne", { count: attention.length })
                      : t("publishing.attention", { count: attention.length })}
                  </span>{" "}
                  <span className="text-muted-foreground">
                    ({attention.slice(0, 3).map((c) => c.display_name || c.provider).join(", ")}
                    {attention.length > 3 ? ", …" : ""}) —{" "}
                    <Link to="/social" className="font-medium underline underline-offset-2">
                      {t("publishing.reconnect")}
                    </Link>
                  </span>
                </p>
              </div>
            )}
            {expiring.length > 0 && (
              <div className="flex items-start gap-2">
                <ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-[hsl(35_85%_45%)]" />
                <p className="text-[11.5px] leading-relaxed">
                  <span className="font-medium">
                    {expiring.length === 1
                      ? t("publishing.expiringOne", { count: expiring.length })
                      : t("publishing.expiring", { count: expiring.length })}
                  </span>{" "}
                  <span className="text-muted-foreground">
                    ({expiring.slice(0, 3).map((c) => c.display_name || c.provider).join(", ")})
                  </span>
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export function SchedulerStrip({ scheduler, onRun, busy }) {
  const t = useTranslation();
  if (!scheduler) return null;
  const last = scheduler.last_run;
  const next = scheduler.next_expected_at ? new Date(scheduler.next_expected_at) : null;

  return (
    <div className="mb-4 flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-border bg-muted/40 px-3.5 py-2.5 text-[11.5px]">
      <span className="flex items-center gap-1.5 font-medium">
        {scheduler.healthy ? (
          <CheckCircle2 className="size-3.5 text-[hsl(150_55%_38%)]" />
        ) : (
          <AlertTriangle className="size-3.5 text-destructive" />
        )}
        {scheduler.healthy ? t("publishing.schedulerActive") : t("publishing.schedulerAttention")}
      </span>
      <span className="text-muted-foreground">
        {t("publishing.lastRun")}{" "}
        {last ? (
          <span className="text-foreground">
            {t("publishing.lastRunDetail", {
              status: t(`publishing.runStatus.${last.status}`),
              delivered: last.delivered,
              skipped: last.skipped,
            })}
            {last.remaining ? t("publishing.lastRunRemaining", { count: last.remaining }) : ""}
          </span>
        ) : (
          t("publishing.never")
        )}
      </span>
      <span className="text-muted-foreground">
        {t("publishing.nextExpected")}{" "}
        <span className="text-foreground">
          {next ? next.toLocaleString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) : "—"} UTC
        </span>
      </span>
      <span className="flex items-center gap-1 text-muted-foreground">
        <Clock className="size-3" />
        {t("publishing.everyMinutes", { count: scheduler.interval_minutes })}
      </span>
      {onRun && (
        <button
          type="button"
          onClick={onRun}
          disabled={busy}
          className="ml-auto text-[11px] font-medium text-primary underline underline-offset-2 disabled:opacity-50"
        >
          {busy ? t("publishing.running") : t("publishing.runNow")}
        </button>
      )}
    </div>
  );
}
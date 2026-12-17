import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Loader2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import PageHeader from "@/components/app/PageHeader";
import { getIntegrationStatus } from "@/lib/status-fns";
import { useTranslation } from "@/i18n/LanguageProvider";

/**
 * Operator diagnostics. Every value here is presence or health — never a secret.
 * The server refuses a caller who is not an app administrator, so hiding the link
 * is convenience, not the control.
 */
export const Route = createFileRoute("/_authed/integration-status")({
  head: () => ({ meta: [{ title: "Integration Status — PostPilot" }] }),
  component: IntegrationStatusPage,
});

function IntegrationStatusPage() {
  const t = useTranslation();
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setError("");
    try {
      setStatus(await getIntegrationStatus({ data: {} }));
    } catch (err) {
      setError(err?.message ?? t("integrationStatus.loadError"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (error) {
    return (
      <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-6">
        <div className="flex items-center gap-2 text-sm font-medium text-destructive">
          <ShieldAlert className="size-4" />
          {t("integrationStatus.adminRequired")}
        </div>
        <p className="mt-1 text-[12.5px] text-muted-foreground">{error}</p>
      </div>
    );
  }

  if (!status) {
    return (
      <div className="grid gap-4 lg:grid-cols-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-40 rounded-2xl" />
        ))}
      </div>
    );
  }

  const pending = status.readiness_checklist.filter((row) => !row.done);

  return (
    <div>
      <PageHeader
        title={t("integrationStatus.title")}
        description={t("integrationStatus.description")}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">{t("integrationStatus.readinessTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {status.readiness_checklist.map((row) => (
              <div key={row.item} className="flex items-start gap-2 text-[12.5px]">
                <span
                  className={`mt-1 size-2 shrink-0 rounded-full ${row.done ? "bg-emerald-500" : "bg-amber-500"}`}
                  aria-hidden
                />
                <div>
                  <p className={row.done ? "text-foreground" : "text-muted-foreground"}>{row.item}</p>
                  {row.note && !row.done && <p className="text-[11px] text-muted-foreground">{row.note}</p>}
                </div>
              </div>
            ))}
            <p className="pt-1 text-[11px] text-muted-foreground">
              {t("integrationStatus.completeOf", {
                done: status.readiness_checklist.length - pending.length,
                total: status.readiness_checklist.length,
              })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">{t("integrationStatus.vaultTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-[12.5px]">
            <Row
              label={t("integrationStatus.configured")}
              value={status.vault.configured ? t("integrationStatus.yes") : t("integrationStatus.no")}
              ok={status.vault.configured}
            />
            <Row label={t("integrationStatus.keyVersion")} value={String(status.vault.key_version)} />
            <Row label={t("integrationStatus.statusCode")} value={status.vault.code || "—"} />
            <p className="pt-1 text-[11px] text-muted-foreground">{status.vault.note}</p>
            <Row
              label={t("integrationStatus.oauthCallbackConfigured")}
              value={status.oauth_callback_configured ? t("integrationStatus.yes") : t("integrationStatus.no")}
              ok={status.oauth_callback_configured}
            />
            <Row label={t("integrationStatus.callbackPath")} value={status.oauth_callback_path} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">{t("integrationStatus.schedulerTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-[12.5px]">
            <Row
              label={t("integrationStatus.cadence")}
              value={t("integrationStatus.everyMinutes", { count: status.scheduler.interval_minutes })}
            />
            <Row
              label={t("integrationStatus.healthy")}
              value={status.scheduler.healthy ? t("integrationStatus.yes") : t("integrationStatus.no")}
              ok={status.scheduler.healthy}
            />
            <Row
              label={t("integrationStatus.lastRun")}
              value={status.scheduler.last_run?.started_at ?? t("integrationStatus.never")}
            />
            <Row label={t("integrationStatus.lastStatus")} value={status.scheduler.last_run?.status ?? "—"} />
            <Row label={t("integrationStatus.nextExpected")} value={status.scheduler.next_expected_at} />
            <Row
              label={t("integrationStatus.failedRuns")}
              value={String(status.scheduler.failed_runs)}
              ok={status.scheduler.failed_runs === 0}
            />
            <Row
              label={t("integrationStatus.lastFailure")}
              value={status.scheduler.last_failure ?? t("integrationStatus.none")}
            />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">{t("integrationStatus.publishingFlagTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-[12.5px]">
            <Row
              label="REAL_PUBLISHING_ENABLED"
              value={status.publishing_flag.enabled ? "true" : "false"}
              ok={!status.publishing_flag.enabled}
            />
            <Row
              label={t("integrationStatus.secretSet")}
              value={status.publishing_flag.configured ? t("integrationStatus.yes") : t("integrationStatus.noDefaultsOff")}
            />
            <p className="pt-1 text-[11px] text-muted-foreground">
              {t("integrationStatus.publishingFlagNote")}
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">{t("integrationStatus.providersTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="py-1.5 pr-3 font-medium">{t("integrationStatus.colProvider")}</th>
                  <th className="py-1.5 pr-3 font-medium">{t("integrationStatus.colState")}</th>
                  <th className="py-1.5 pr-3 font-medium">{t("integrationStatus.colRenewal")}</th>
                  <th className="py-1.5 pr-3 font-medium">{t("integrationStatus.colAccounts")}</th>
                  <th className="py-1.5 font-medium">{t("integrationStatus.colMissing")}</th>
                </tr>
              </thead>
              <tbody>
                {status.providers.map((provider) => (
                  <tr key={provider.id} className="border-t border-border/60">
                    <td className="py-1.5 pr-3">{provider.label}</td>
                    <td className="py-1.5 pr-3 text-muted-foreground">{provider.state.replace(/_/g, " ")}</td>
                    <td className="py-1.5 pr-3 text-muted-foreground">
                      {provider.refresh_supported
                        ? provider.refresh_note.split(".")[0]
                        : t("integrationStatus.reauthorizationOnly")}
                    </td>
                    <td className="py-1.5 pr-3">{provider.connected_accounts}</td>
                    <td className="py-1.5 text-[11px] text-muted-foreground">
                      {provider.missing.length ? provider.missing.join(", ") : t("integrationStatus.none")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">{t("integrationStatus.consumptionTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="text-[11px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="py-1.5 pr-3 font-medium">{t("integrationStatus.cadence")}</th>
                  <th className="py-1.5 pr-3 font-medium">{t("integrationStatus.colRunsDay")}</th>
                  <th className="py-1.5 pr-3 font-medium">{t("integrationStatus.colRunsMonth")}</th>
                  <th className="py-1.5 pr-3 font-medium">{t("integrationStatus.colStepsMonth")}</th>
                  <th className="py-1.5 font-medium">{t("integrationStatus.colCredits")}</th>
                </tr>
              </thead>
              <tbody>
                {status.consumption.map((row) => (
                  <tr key={row.every_minutes} className="border-t border-border/60">
                    <td className="py-1.5 pr-3">{t("integrationStatus.everyMin", { count: row.every_minutes })}</td>
                    <td className="py-1.5 pr-3">{row.runs_per_day}</td>
                    <td className="py-1.5 pr-3">{row.runs_per_month.toLocaleString("en-US")}</td>
                    <td className="py-1.5 pr-3">{row.workflow_steps_per_month.toLocaleString("en-US")}</td>
                    <td className="py-1.5 font-medium">{row.estimated_integration_credits.toLocaleString("en-US")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-[11px] text-muted-foreground">
              {t("integrationStatus.consumptionNote")}
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">{t("integrationStatus.accountsTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              [t("integrationStatus.totalConnections"), status.accounts.total],
              [t("integrationStatus.liveAccounts"), status.accounts.live],
              [t("integrationStatus.expiring48"), status.accounts.expiring_within_48h],
              [t("integrationStatus.needReconnection"), status.accounts.needing_reconnection],
            ].map(([label, value]) => (
              <div key={label}>
                <p className="text-[11px] text-muted-foreground">{label}</p>
                <p className="font-display text-lg font-semibold">{value}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 flex items-center gap-2 text-[11px] text-muted-foreground">
        <CheckCircle2 className="size-3.5" />
        {t("integrationStatus.checkedAt", { value: status.checked_at })}
        <Button size="sm" variant="ghost" className="ml-auto h-7 text-[11px]" onClick={load}>
          <Loader2 className="mr-1 size-3" />
          {t("integrationStatus.refresh")}
        </Button>
      </div>
    </div>
  );
}

function Row({ label, value, ok }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className={`font-medium ${ok === false ? "text-amber-600 dark:text-amber-400" : ""}`}>{value}</span>
    </div>
  );
}
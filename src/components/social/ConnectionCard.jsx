import { RefreshCw, ShieldCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import StatusPill from "./StatusPill";
import { providerLabel } from "@/lib/social/providers";
import { connectionStatusMeta } from "@/lib/social/lifecycle";
import { expiryState, formatWhen, initials } from "@/lib/social/format";
import { useTranslation } from "@/i18n/LanguageProvider";

const EXPIRY_TONE = {
  expired: "text-destructive",
  soon: "text-[hsl(35_85%_32%)] dark:text-[hsl(43_95%_78%)]",
  valid: "text-muted-foreground",
  unknown: "text-muted-foreground",
};

const STATUS_KEY = {
  connected: "connected",
  expired: "connectionExpired",
  needs_attention: "needsAttention",
  error: "failed",
  disconnected: "disconnected",
};

export default function ConnectionCard({ connection, busy, onValidate, onReconnect, onDisconnect }) {
  const t = useTranslation();
  const meta = connectionStatusMeta(connection.status);
  const disconnected = connection.status === "disconnected";
  const expiry = expiryState(connection.token_expires_at);
  const statusLabel = STATUS_KEY[connection.status] ? t(`status.${STATUS_KEY[connection.status]}`) : meta.label;

  return (
    <Card>
      <CardContent className="p-5">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-[13px] font-semibold text-accent-foreground">
            {initials(connection.display_name)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="truncate font-display text-sm font-semibold">
                {connection.display_name || t("social.unnamed")}
              </p>
              <StatusPill tone={meta.tone}>{statusLabel}</StatusPill>
              {connection.mode === "simulation" && <StatusPill tone="gray">{t("social.simulation")}</StatusPill>}
            </div>
            <p className="mt-0.5 text-[11.5px] text-muted-foreground">
              {providerLabel(connection.simulated_platform || connection.provider)} ·{" "}
              {connection.account_type || t("social.account")}
            </p>
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-3 text-[11.5px]">
          <div>
            <dt className="text-muted-foreground">{t("social.authExpires")}</dt>
            <dd className={`font-medium ${EXPIRY_TONE[expiry]}`}>
              {connection.token_expires_at ? formatWhen(connection.token_expires_at) : t("social.noExpiry")}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("social.lastValidated")}</dt>
            <dd className="font-medium">{formatWhen(connection.last_validated_at)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("social.lastSynced")}</dt>
            <dd className="font-medium">{formatWhen(connection.last_synced_at)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">{t("social.credentialSource")}</dt>
            <dd className="font-medium" title={connection.credential_blocked_reason || undefined}>
              {connection.credential_strategy_label ?? t("social.simulation")}
              {connection.mode === "simulation"
                ? t("social.noCredential")
                : connection.credential_ready
                  ? t("social.ready")
                  : t("social.notReady")}
            </dd>
          </div>
        </dl>

        {connection.capabilities.length > 0 && (
          <div className="mt-3">
            <p className="text-[11px] text-muted-foreground">{t("social.capabilities")}</p>
            <div className="mt-1 flex flex-wrap gap-1">
              {connection.capabilities.slice(0, 6).map((id) => (
                <span key={id} className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  {t(`social.operation.${id}`)}
                </span>
              ))}
              {connection.capabilities.length > 6 && (
                <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                  +{connection.capabilities.length - 6}
                </span>
              )}
            </div>
          </div>
        )}

        {connection.last_error && (
          <p className="mt-3 rounded-lg border border-destructive/30 bg-destructive/5 px-2.5 py-1.5 text-[11.5px] text-destructive">
            {connection.last_error}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
          <Button size="sm" variant="outline" className="h-7 text-[11px]" disabled={busy || disconnected} onClick={onValidate}>
            <ShieldCheck className="mr-1 size-3" />
            {t("social.validate")}
          </Button>
          <Button size="sm" variant="outline" className="h-7 text-[11px]" disabled={busy} onClick={onReconnect}>
            <RefreshCw className={`mr-1 size-3 ${busy ? "animate-spin" : ""}`} />
            {t("social.reconnect")}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto h-7 text-[11px] text-destructive hover:text-destructive"
            disabled={busy || disconnected}
            onClick={onDisconnect}
          >
            <Trash2 className="mr-1 size-3" />
            {t("social.disconnect")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
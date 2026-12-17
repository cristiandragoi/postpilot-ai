import { useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Loader2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { beginProviderAuthorization, setConnectionBrand } from "@/lib/provider-setup-fns";
import { listBrands } from "@/lib/server-fns";
import { useTranslation } from "@/i18n/LanguageProvider";

const STATUS_KEY = {
  connected: "connected",
  expired: "connectionExpired",
  needs_attention: "needsAttention",
  error: "failed",
  disconnected: "disconnected",
};

/**
 * Connection wizard: platform → permissions → authorization → discovered accounts →
 * brand assignment → done. Every state the customer can land in has its own screen,
 * including cancellation, missing configuration, no eligible accounts and a failed
 * authorization. No credential is ever entered here; the provider issues it.
 */
export default function ConnectProviderWizard({ open, onOpenChange, workspaceId, readiness, connections, initialProvider, onRefresh }) {
  const t = useTranslation();
  const [providerId, setProviderId] = useState(initialProvider ?? "");
  const [step, setStep] = useState(initialProvider ? "permissions" : "platform");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [brands, setBrands] = useState([]);

  useEffect(() => {
    if (!open) return;
    setProviderId(initialProvider ?? "");
    setStep(initialProvider ? "permissions" : "platform");
    setError("");
  }, [open, initialProvider]);

  useEffect(() => {
    if (!open || !workspaceId) return;
    listBrands({ data: { workspace_id: workspaceId } })
      .then((rows) => setBrands(Array.isArray(rows) ? rows : []))
      .catch(() => setBrands([]));
  }, [open, workspaceId]);

  const provider = readiness?.providers?.find((p) => p.id === providerId) ?? null;
  const discovered = (connections ?? []).filter((c) => c.provider === providerId && c.mode === "live");

  async function authorize() {
    setBusy("authorize");
    setError("");
    try {
      const result = await beginProviderAuthorization({ data: { workspace_id: workspaceId, provider_id: providerId } });
      if (result?.authorization_url) {
        window.location.href = result.authorization_url;
        return;
      }
      setError(t("social.noAuthUrl"));
    } catch (err) {
      setError(err?.message ?? t("social.authorizeError"));
    } finally {
      setBusy("");
    }
  }

  async function assign(connectionId, brandId) {
    setBusy(connectionId);
    setError("");
    try {
      await setConnectionBrand({ data: { workspace_id: workspaceId, connection_id: connectionId, brand_id: brandId } });
      await onRefresh?.();
    } catch (err) {
      setError(err?.message ?? t("social.assignError"));
    } finally {
      setBusy("");
    }
  }

  const configured = provider && provider.state !== "configuration_required";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {step === "platform" && t("social.connectPlatform")}
            {step === "permissions" && t("social.wizardConnectTitle", { label: provider?.label ?? t("social.sectionPlatforms") })}
            {step === "accounts" && t("social.wizardAccountsTitle")}
          </DialogTitle>
          <DialogDescription>
            {step === "platform" && t("social.wizardPlatformDesc")}
            {step === "permissions" && t("social.wizardPermissionsDesc")}
            {step === "accounts" && t("social.wizardAccountsDesc")}
          </DialogDescription>
        </DialogHeader>

        {error && (
          <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
            {error}
          </p>
        )}

        {step === "platform" && (
          <div className="space-y-2">
            {(readiness?.providers ?? []).map((row) => (
              <button
                key={row.id}
                type="button"
                onClick={() => {
                  setProviderId(row.id);
                  setStep("permissions");
                  setError("");
                }}
                className="flex w-full items-center justify-between gap-3 rounded-xl border border-border px-3.5 py-2.5 text-left transition hover:border-primary/40 hover:bg-accent/40"
              >
                <span>
                  <span className="block text-[13px] font-medium">{row.label}</span>
                  <span className="block text-[11px] text-muted-foreground">
                    {row.state === "configuration_required"
                      ? t("social.configurationRequired")
                      : t("social.readyToAuthorize")}
                    {row.connected_accounts > 0
                      ? ` · ${t("social.connectedCount", { count: row.connected_accounts })}`
                      : ""}
                  </span>
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {t("social.scopesCount", { count: row.scopes.length })}
                </span>
              </button>
            ))}
          </div>
        )}

        {step === "permissions" && provider && (
          <div className="space-y-3 text-[12.5px]">
            <div>
              <p className="font-medium">{t("social.permissionsRequested")}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {provider.scopes.map((scope) => (
                  <span key={scope} className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground">
                    {scope}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <p className="font-medium">{t("social.afterApprove")}</p>
              <p className="mt-1 text-muted-foreground">
                {provider.multi_resource ? t("social.afterApproveMulti") : t("social.afterApproveSingle")}
              </p>
            </div>

            {!configured && (
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2">
                <p className="flex items-center gap-1.5 font-medium text-amber-700 dark:text-amber-400">
                  <ShieldAlert className="size-3.5" />
                  {t("social.notConfigured", { label: provider.label })}
                </p>
                <p className="mt-1 text-[11.5px] text-muted-foreground">
                  {t("social.missingList", {
                    items: provider.missing.length ? provider.missing.join(", ") : t("social.nothingReported"),
                  })}
                </p>
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <Button size="sm" variant="ghost" className="h-8 text-[11.5px]" onClick={() => setStep("platform")}>
                <ArrowLeft className="mr-1 size-3.5" />
                {t("common.back")}
              </Button>
              <Button
                size="sm"
                className="ml-auto h-8 text-[11.5px]"
                disabled={!configured || busy === "authorize"}
                onClick={authorize}
              >
                {busy === "authorize" ? <Loader2 className="mr-1 size-3.5 animate-spin" /> : null}
                {t("social.startAuthorization")}
              </Button>
              {discovered.length > 0 && (
                <Button size="sm" variant="outline" className="h-8 text-[11.5px]" onClick={() => setStep("accounts")}>
                  {t("social.reviewConnected", { count: discovered.length })}
                </Button>
              )}
            </div>
          </div>
        )}

        {step === "accounts" && (
          <div className="space-y-2">
            {discovered.length === 0 ? (
              <p className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-[12px] text-muted-foreground">
                {t("social.noAccountsFound")}
              </p>
            ) : (
              discovered.map((connection) => (
                <div key={connection.id} className="rounded-xl border border-border px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[12.5px] font-medium">{connection.display_name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {connection.account_type || connection.provider} ·{" "}
                        {STATUS_KEY[connection.status]
                          ? t(`status.${STATUS_KEY[connection.status]}`)
                          : connection.status.replace(/_/g, " ")}
                      </p>
                    </div>
                    <CheckCircle2 className="size-4 text-emerald-500" />
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <Select
                      value={connection.brand_id || "none"}
                      onValueChange={(value) => assign(connection.id, value === "none" ? "" : value)}
                      disabled={busy === connection.id}
                    >
                      <SelectTrigger className="h-8 text-[11.5px]">
                        <SelectValue placeholder={t("social.assignBrand")} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">{t("social.noBrand")}</SelectItem>
                        {brands.map((brand) => (
                          <SelectItem key={brand.id} value={brand.id}>
                            {brand.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              ))
            )}
            <Button size="sm" className="h-8 w-full text-[11.5px]" onClick={() => onOpenChange(false)}>
              {t("social.done")}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
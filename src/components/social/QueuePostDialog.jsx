import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DELAY_POLICIES } from "@/lib/social/freshness";
import { PUBLISH_SCENARIOS } from "@/lib/social/lifecycle";
import { providerLabel } from "@/lib/social/providers";
import { previewPublishValidation } from "@/lib/social-fns";
import { useTranslation } from "@/i18n/LanguageProvider";

const pad = (n) => String(n).padStart(2, "0");
const toLocalInput = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

const SCHEDULABLE = ["draft", "generated", "approved", "scheduled"];

export default function QueuePostDialog({ open, onOpenChange, contents, connections, onSubmit, busy, error }) {
  const t = useTranslation();
  const preview = useServerFn(previewPublishValidation);
  const [contentId, setContentId] = useState("");
  const [connectionId, setConnectionId] = useState("");
  const [when, setWhen] = useState("");
  const [scenario, setScenario] = useState("success");
  const [policy, setPolicy] = useState("max_delay");
  const [delayHours, setDelayHours] = useState("24");
  const [deadline, setDeadline] = useState("");
  const [validation, setValidation] = useState(null);
  const [checking, setChecking] = useState(false);
  const [previewError, setPreviewError] = useState("");

  const activeConnections = useMemo(() => connections.filter((c) => c.status === "connected"), [connections]);
  const selectedConnection = activeConnections.find((c) => c.id === connectionId) ?? null;
  const selectedContent = contents.find((c) => c.id === contentId) ?? null;

  const eligible = useMemo(() => {
    const base = contents.filter((c) => SCHEDULABLE.includes(c.status));
    if (!selectedConnection) return base;
    const platform = selectedConnection.simulated_platform || selectedConnection.provider;
    return base.filter((c) => c.platform === platform);
  }, [contents, selectedConnection]);

  useEffect(() => {
    if (!open) return;
    setContentId("");
    setConnectionId("");
    setScenario("success");
    setPolicy("max_delay");
    setDelayHours("24");
    setDeadline("");
    setValidation(null);
    setPreviewError("");
    setWhen(toLocalInput(new Date(Date.now() + 3_600_000)));
  }, [open]);

  useEffect(() => {
    if (!open || !contentId || !connectionId) {
      setValidation(null);
      return;
    }
    let active = true;
    setChecking(true);
    setPreviewError("");
    preview({ data: { workspace_id: selectedConnection.workspace_id, content_id: contentId, connection_id: connectionId } })
      .then((result) => {
        if (active) setValidation(result);
      })
      .catch((err) => {
        if (active) setPreviewError(err?.message ?? t("publishing.dialog.previewError"));
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, [open, contentId, connectionId]);

  const hoursValid = policy === "whenever" || (Number(delayHours) >= 1 && Number(delayHours) <= 720);
  const canSubmit = !!contentId && !!connectionId && !!when && hoursValid && validation?.ok === true && !busy;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("publishing.dialog.queueTitle")}</DialogTitle>
          <DialogDescription>{t("publishing.dialog.queueDesc")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label className="text-[12px]">{t("publishing.dialog.targetAccount")}</Label>
            <Select value={connectionId} onValueChange={setConnectionId}>
              <SelectTrigger>
                <SelectValue
                  placeholder={
                    activeConnections.length
                      ? t("publishing.dialog.chooseAccount")
                      : t("publishing.dialog.noConnectedAccount")
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {activeConnections.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.display_name} · {providerLabel(c.simulated_platform || c.provider)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-[12px]">{t("publishing.dialog.content")}</Label>
            <Select value={contentId} onValueChange={setContentId}>
              <SelectTrigger>
                <SelectValue
                  placeholder={eligible.length ? t("publishing.dialog.chooseContent") : t("publishing.dialog.noEligibleContent")}
                />
              </SelectTrigger>
              <SelectContent>
                {eligible.slice(0, 60).map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.title || t("publishing.untitled")}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedConnection && eligible.length === 0 && (
              <p className="mt-1 text-[11px] text-muted-foreground">
                {t("publishing.dialog.noEligibleFor", {
                  platform: providerLabel(selectedConnection.simulated_platform),
                })}
              </p>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label className="text-[12px]">{t("publishing.dialog.scheduledTime")}</Label>
              <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
            </div>
            <div>
              <Label className="text-[12px]">{t("publishing.dialog.simulatedOutcome")}</Label>
              <Select value={scenario} onValueChange={setScenario}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PUBLISH_SCENARIOS.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {t(`publishing.scenario.${s.id}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <p className="-mt-1 text-[11px] text-muted-foreground">{t(`publishing.scenarioDesc.${scenario}`)}</p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label className="text-[12px]">{t("publishing.dialog.cannotPublishOnTime")}</Label>
              <Select value={policy} onValueChange={setPolicy}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {DELAY_POLICIES.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {t(`publishing.delayPolicy.${p.id}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {policy === "max_delay" && (
              <div>
                <Label className="text-[12px]">{t("publishing.dialog.maxDelayHours")}</Label>
                <Input
                  type="number"
                  min={1}
                  max={720}
                  value={delayHours}
                  onChange={(e) => setDelayHours(e.target.value)}
                />
              </div>
            )}
          </div>
          <p className="-mt-1 text-[11px] text-muted-foreground">{t(`publishing.delayPolicyDesc.${policy}`)}</p>

          <div>
            <Label className="text-[12px]">{t("publishing.dialog.absoluteDeadline")}</Label>
            <Input type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
            <p className="mt-1 text-[11px] text-muted-foreground">{t("publishing.dialog.deadlineHint")}</p>
          </div>

          {checking && (
            <p className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
              <Loader2 className="size-3.5 animate-spin" />
              {t("publishing.dialog.checkingCapabilities")}
            </p>
          )}

          {validation && !checking && (
            <div className="space-y-1.5">
              {validation.ok ? (
                <p className="flex items-center gap-1.5 rounded-lg border border-[hsl(150_45%_82%)] bg-[hsl(150_55%_94%)] px-2.5 py-1.5 text-[11.5px] text-[hsl(155_65%_26%)] dark:border-[hsl(155_35%_28%)] dark:bg-[hsl(155_40%_16%)] dark:text-[hsl(150_60%_76%)]">
                  <CheckCircle2 className="size-3.5" />
                  {t("publishing.dialog.capabilityPassed", { platform: selectedContent?.platform || "" })}
                </p>
              ) : (
                validation.errors.map((issue) => (
                  <p
                    key={issue.code}
                    className="flex items-start gap-1.5 rounded-lg border border-destructive/30 bg-destructive/5 px-2.5 py-1.5 text-[11.5px] text-destructive"
                  >
                    <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
                    {issue.message}
                  </p>
                ))
              )}
              {validation.warnings.map((issue) => (
                <p
                  key={issue.code}
                  className="rounded-lg border border-[hsl(43_85%_82%)] bg-[hsl(43_95%_94%)] px-2.5 py-1.5 text-[11.5px] text-[hsl(35_85%_32%)] dark:border-[hsl(35_45%_30%)] dark:bg-[hsl(35_50%_18%)] dark:text-[hsl(43_95%_78%)]"
                >
                  {issue.message}
                </p>
              ))}
              {!validation.limitsVerified && (
                <p className="text-[10.5px] text-muted-foreground">{validation.limitsNote}</p>
              )}
            </div>
          )}

          {previewError && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-2.5 py-1.5 text-[11.5px] text-destructive">
              {previewError}
            </p>
          )}

          {error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-2.5 py-1.5 text-[11.5px] text-destructive">
              {error}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {t("publishing.cancel")}
          </Button>
          <Button
            type="button"
            disabled={!canSubmit}
            onClick={() =>
              onSubmit({
                content_id: contentId,
                connection_id: connectionId,
                scheduled_for: new Date(when).toISOString(),
                simulation_scenario: scenario,
                max_delay_hours: policy === "whenever" ? 0 : Number(delayHours),
                publish_deadline: deadline ? new Date(deadline).toISOString() : undefined,
              })
            }
          >
            {busy && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
            {t("publishing.dialog.queueSubmit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
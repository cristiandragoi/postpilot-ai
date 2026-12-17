import { Link } from "@tanstack/react-router";
import { Ban, Check, Loader2, Play, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n/LanguageProvider";

/** Visual tone per run status. The wording lives in the dictionaries. */
const STATUS_TONE = {
  proposed: "border-[hsl(43_85%_82%)] bg-[hsl(43_95%_94%)] text-[hsl(35_85%_32%)] dark:border-[hsl(35_45%_30%)] dark:bg-[hsl(35_50%_18%)] dark:text-[hsl(43_95%_78%)]",
  running: "border-border bg-muted text-muted-foreground",
  completed: "border-[hsl(150_45%_82%)] bg-[hsl(150_55%_94%)] text-[hsl(155_65%_26%)] dark:border-[hsl(155_35%_28%)] dark:bg-[hsl(155_40%_16%)] dark:text-[hsl(150_60%_76%)]",
  partially_completed: "border-[hsl(43_85%_82%)] bg-[hsl(43_95%_94%)] text-[hsl(35_85%_32%)] dark:border-[hsl(35_45%_30%)] dark:bg-[hsl(35_50%_18%)] dark:text-[hsl(43_95%_78%)]",
  recovery_required: "border-[hsl(0_70%_88%)] bg-[hsl(0_80%_96%)] text-[hsl(0_65%_40%)] dark:border-[hsl(0_40%_30%)] dark:bg-[hsl(0_40%_18%)] dark:text-[hsl(0_80%_80%)]",
  failed: "border-[hsl(0_70%_88%)] bg-[hsl(0_80%_96%)] text-[hsl(0_65%_40%)] dark:border-[hsl(0_40%_30%)] dark:bg-[hsl(0_40%_18%)] dark:text-[hsl(0_80%_80%)]",
  cancelled: "border-border bg-muted text-muted-foreground",
};

const STATUS_KEY = {
  proposed: "command.plan.status.proposed",
  running: "command.plan.status.running",
  completed: "command.plan.status.completed",
  partially_completed: "command.plan.status.partially_completed",
  recovery_required: "command.plan.status.recovery_required",
  failed: "command.plan.status.failed",
  cancelled: "command.plan.status.cancelled",
};

const ACTION_KEY = {
  brand_profile: "command.action.brand_profile",
  list_campaigns: "command.action.list_campaigns",
  list_drafts: "command.action.list_drafts",
  list_calendar: "command.action.list_calendar",
  create_campaign: "command.action.create_campaign",
  create_ideas: "command.action.create_ideas",
  generate_content: "command.action.generate_content",
};

const isWrite = (type) => ["create_campaign", "create_ideas", "generate_content"].includes(type);

const RECOVER_KEY = {
  recovery_required: "command.plan.recover.recovery_required",
  partially_completed: "command.plan.recover.partially_completed",
  running: "command.plan.recover.running",
};

export default function PlanCard({ run, busy, onExecute, onCancel, onRecover }) {
  const t = useTranslation();
  if (!run) return null;
  const tone = STATUS_TONE[run.status] ?? STATUS_TONE.proposed;
  const steps = Array.isArray(run.steps) ? run.steps : [];
  const results = Array.isArray(run.results) ? run.results : [];
  const writes = steps.filter((s) => isWrite(s.type)).length;
  const interrupted = run.status === "running" && run.lease_expired;
  const recoverable =
    Boolean(onRecover) &&
    !busy &&
    (run.status === "recovery_required" || run.status === "partially_completed" || interrupted);

  const statusLabel = (status) => (STATUS_KEY[status] ? t(STATUS_KEY[status]) : status);
  const actionLabel = (type) => (ACTION_KEY[type] ? t(ACTION_KEY[type]) : type);

  return (
    <div className="mt-2 rounded-xl border border-border bg-background/80 p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 flex-1 font-display text-[13px] font-semibold">
          {run.plan_title || t("command.plan.proposedTitle")}
        </p>
        <Badge variant="outline" className={cn("rounded-full border px-2 py-0.5 text-[10px] font-medium", tone)}>
          {interrupted ? statusLabel("recovery_required") : statusLabel(run.status)}
        </Badge>
      </div>

      {run.plan_summary && <p className="mt-1.5 text-[12.5px] leading-relaxed text-muted-foreground">{run.plan_summary}</p>}

      <ol className="mt-3 space-y-1.5">
        {steps.map((step, index) => {
          const result = results[index];
          return (
            <li key={index} className="flex items-start gap-2 rounded-lg border border-border/70 bg-card px-2.5 py-2">
              <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-muted text-[9px] font-semibold text-muted-foreground">
                {index + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12.5px] font-medium">{step.label || actionLabel(step.type)}</span>
                <span className="block text-[11px] text-muted-foreground">
                  {actionLabel(step.type)}
                  {isWrite(step.type) ? ` · ${t("command.plan.changesWorkspace")}` : ` · ${t("command.plan.readOnly")}`}
                </span>
                {result && (
                  <span
                    className={cn(
                      "mt-1 flex items-start gap-1 text-[11.5px]",
                      result.ok ? "text-foreground" : "text-destructive",
                    )}
                  >
                    {result.ok ? <Check className="mt-0.5 size-3 shrink-0 text-[hsl(155_65%_36%)]" /> : <X className="mt-0.5 size-3 shrink-0" />}
                    <span>{result.message}</span>
                  </span>
                )}
                {result?.links?.length > 0 && (
                  <span className="mt-1 flex flex-wrap gap-1.5">
                    {result.links.map((link) => (
                      <Link
                        key={link.to + link.label}
                        to={link.to}
                        className="rounded-md border border-border px-1.5 py-0.5 text-[10.5px] font-medium text-primary hover:bg-accent"
                      >
                        {link.label}
                      </Link>
                    ))}
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>

      {run.status === "proposed" && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={onExecute} disabled={busy} className="gap-1.5">
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />}
            {writes > 0 ? t("command.plan.runWithChanges", { count: writes }) : t("command.plan.run")}
          </Button>
          <Button size="sm" variant="outline" onClick={onCancel} disabled={busy} className="gap-1.5">
            <Ban className="size-3.5" />
            {t("command.cancel")}
          </Button>
          <span className="text-[11px] text-muted-foreground">{t("command.nothingRuns")}</span>
        </div>
      )}

      {run.status === "running" && !interrupted && (
        <p className="mt-3 flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
          <Loader2 className="size-3.5 animate-spin" />
          {t("command.plan.runningPlan")}
        </p>
      )}

      {recoverable && (
        <div className="mt-3 rounded-lg border border-border bg-muted/50 px-2.5 py-2">
          <p className="text-[11.5px] leading-relaxed text-muted-foreground">
            {interrupted
              ? t("command.plan.recoverNote.interrupted")
              : run.status === "partially_completed"
                ? t("command.plan.recoverNote.partial")
                : t("command.plan.recoverNote.retry")}
          </p>
          <Button size="sm" variant="outline" onClick={onRecover} className="mt-2 gap-1.5">
            <RotateCcw className="size-3.5" />
            {RECOVER_KEY[run.status] ? t(RECOVER_KEY[run.status]) : t("command.plan.recoverDefault")}
          </Button>
        </div>
      )}

      {run.error && (run.status === "failed" || run.status === "recovery_required") && (
        <p className="mt-2 rounded-lg border border-destructive/30 bg-destructive/5 px-2.5 py-1.5 text-[11.5px] text-destructive">
          {run.error}
        </p>
      )}
    </div>
  );
}
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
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
import { useTranslation } from "@/i18n/LanguageProvider";

const pad = (n) => String(n).padStart(2, "0");
const toLocalInput = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

/**
 * Explicit authorisation to publish a job that was held for review or ran out of time.
 * It restates the time and the delay policy; it never approves the content itself.
 */
export default function RescheduleDialog({ open, onOpenChange, job, onSubmit, busy, error }) {
  const t = useTranslation();
  const [when, setWhen] = useState("");
  const [policy, setPolicy] = useState("max_delay");
  const [delayHours, setDelayHours] = useState("24");
  const [deadline, setDeadline] = useState("");

  useEffect(() => {
    if (!open) return;
    setWhen(toLocalInput(new Date(Date.now() + 3_600_000)));
    setPolicy(job?.freshness_policy === "whenever" ? "whenever" : "max_delay");
    setDelayHours(String(job?.max_delay_hours || 24));
    setDeadline("");
  }, [open, job?.id]);

  const hoursValid = policy === "whenever" || (Number(delayHours) >= 1 && Number(delayHours) <= 720);
  const canSubmit = !!when && hoursValid && !busy;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("publishing.dialog.rescheduleTitle")}</DialogTitle>
          <DialogDescription>{t("publishing.dialog.rescheduleDesc")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label className="text-[12px]">{t("publishing.dialog.publishAt")}</Label>
            <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
          </div>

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

          <div>
            <Label className="text-[12px]">{t("publishing.dialog.absoluteDeadline")}</Label>
            <Input type="datetime-local" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </div>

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
                scheduled_for: new Date(when).toISOString(),
                max_delay_hours: policy === "whenever" ? 0 : Number(delayHours),
                publish_deadline: deadline ? new Date(deadline).toISOString() : undefined,
              })
            }
          >
            {busy && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
            {t("publishing.dialog.rescheduleSubmit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
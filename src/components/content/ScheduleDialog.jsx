import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fromLocalInput, toLocalInput } from "@/lib/content-text";
import { updateContent } from "@/lib/server-fns";
import { useTranslation } from "@/i18n/LanguageProvider";

export default function ScheduleDialog({ item, workspaceId, open, onOpenChange, onScheduled }) {
  const t = useTranslation();
  const [value, setValue] = useState(() => toLocalInput(item.scheduled_for) || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e) {
    e.preventDefault();
    if (!value) {
      setError(t("content.scheduleMissing"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const updated = await updateContent({
        data: {
          id: item.id,
          workspace_id: workspaceId,
          patch: { scheduled_for: fromLocalInput(value), status: "scheduled" },
        },
      });
      onScheduled(updated);
      onOpenChange(false);
    } catch (err) {
      setError(err?.message ?? t("calendar.scheduleError"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("content.addToCalendar")}</DialogTitle>
          <DialogDescription>{t("content.scheduleDesc")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div>
            <Label className="text-[12px]">{t("content.dateTime")}</Label>
            <Input type="datetime-local" value={value} onChange={(e) => setValue(e.target.value)} />
            <p className="mt-1 text-[11px] text-muted-foreground">{t("content.tzHint")}</p>
          </div>
          {error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={busy}>
              {busy && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
              {t("content.schedule")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
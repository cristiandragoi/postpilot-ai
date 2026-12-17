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
import { useTranslation } from "@/i18n/LanguageProvider";

/**
 * Resolves an uncertain delivery. The user must state what actually happened before
 * the job can move on, which is what prevents a duplicate publication.
 */
export default function ReconcileDialog({ open, onOpenChange, job, onSubmit, busy, error }) {
  const t = useTranslation();
  const [externalId, setExternalId] = useState("");

  useEffect(() => {
    if (open) setExternalId("");
  }, [open]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("publishing.dialog.reconcileTitle")}</DialogTitle>
          <DialogDescription>{t("publishing.dialog.reconcileDesc")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-[11.5px] text-muted-foreground">
            {job?.content_title || t("publishing.dialog.thisJob")} ·{" "}
            {t("publishing.dialog.attemptsLine", {
              count: job?.attempt_count ?? 0,
              max: job?.max_attempts ?? 3,
            })}
          </div>
          <div>
            <Label className="text-[12px]">{t("publishing.dialog.externalPostId")}</Label>
            <Input
              value={externalId}
              onChange={(e) => setExternalId(e.target.value)}
              maxLength={120}
              placeholder={t("publishing.dialog.externalPostPlaceholder")}
            />
          </div>
          {error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-2.5 py-1.5 text-[11.5px] text-destructive">
              {error}
            </p>
          )}
        </div>

        <DialogFooter className="flex-col gap-2 sm:flex-row">
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {t("publishing.cancel")}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => onSubmit({ outcome: "not_published", external_post_id: "" })}
          >
            {busy && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
            {t("publishing.dialog.notPublished")}
          </Button>
          <Button
            type="button"
            disabled={busy}
            onClick={() => onSubmit({ outcome: "published", external_post_id: externalId.trim() })}
          >
            {busy && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
            {t("publishing.dialog.publishedOutcome")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
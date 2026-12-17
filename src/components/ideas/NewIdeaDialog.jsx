import { useEffect, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PLATFORMS } from "@/lib/content-meta";
import { useTranslation } from "@/i18n/LanguageProvider";

const EMPTY = { title: "", description: "", hook: "", platform: "" };

export default function NewIdeaDialog({ open, onOpenChange, busy, onSubmit }) {
  const t = useTranslation();
  const [form, setForm] = useState(EMPTY);
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  useEffect(() => {
    if (open) setForm(EMPTY);
  }, [open]);

  const submit = (event) => {
    event.preventDefault();
    if (busy || form.title.trim().length < 2) return;
    onSubmit({
      title: form.title.trim(),
      description: form.description.trim() || undefined,
      hook: form.hook.trim() || undefined,
      platform: form.platform || undefined,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("ideas.new.title")}</DialogTitle>
          <DialogDescription>{t("ideas.newDescription")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-3">
          <div>
            <Label htmlFor="new-idea-title">{t("ideas.field.title")}</Label>
            <Input
              id="new-idea-title"
              className="mt-1.5"
              value={form.title}
              onChange={(e) => set("title", e.target.value)}
              maxLength={200}
              placeholder={t("ideas.new.titlePlaceholder")}
            />
          </div>
          <div>
            <Label htmlFor="new-idea-description">{t("ideas.field.description")}</Label>
            <Textarea
              id="new-idea-description"
              className="mt-1.5"
              rows={3}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              maxLength={1500}
              placeholder={t("ideas.new.descPlaceholder")}
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="new-idea-hook">{t("ideas.field.hook")}</Label>
              <Input
                id="new-idea-hook"
                className="mt-1.5"
                value={form.hook}
                onChange={(e) => set("hook", e.target.value)}
                maxLength={400}
                placeholder={t("ideas.new.hookPlaceholder")}
              />
            </div>
            <div>
              <Label>{t("ideas.field.platform")}</Label>
              <Select value={form.platform || "any"} onValueChange={(v) => set("platform", v === "any" ? "" : v)}>
                <SelectTrigger className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">{t("ideas.new.undecided")}</SelectItem>
                  {PLATFORMS.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
              {t("ideas.newCancel")}
            </Button>
            <Button
              type="submit"
              disabled={busy || form.title.trim().length < 2}
              className="gap-1.5"
              aria-label={t("ideas.new.save")}
            >
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
              {t("ideas.new.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
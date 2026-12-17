import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PLATFORMS } from "@/lib/content-meta";
import { IDEA_STATUS } from "@/components/ideas/IdeaCard";
import { useTranslation } from "@/i18n/LanguageProvider";

const EDITABLE_STATUS = ["new", "saved", "in_development", "archived"];

export default function EditIdeaDialog({ idea, onOpenChange, busy, onSubmit }) {
  const t = useTranslation();
  const [form, setForm] = useState(null);

  useEffect(() => {
    if (idea) {
      setForm({
        title: idea.title ?? "",
        description: idea.description ?? "",
        hook: idea.hook ?? "",
        angle: idea.angle ?? "",
        format: idea.format ?? "",
        platform: idea.platform ?? "",
        audience: idea.audience ?? "",
        objective: idea.objective ?? "",
        effort: idea.effort ?? "medium",
        relevance: idea.relevance ?? 3,
        seasonal_note: idea.seasonal_note ?? "",
        status: EDITABLE_STATUS.includes(idea.status) ? idea.status : "saved",
      });
    }
  }, [idea]);

  if (!idea || !form) return null;
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  return (
    <Dialog open={!!idea} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("ideas.edit.title")}</DialogTitle>
          <DialogDescription>{t("ideas.edit.hint")}</DialogDescription>
        </DialogHeader>

        <div className="grid gap-3">
          <div>
            <Label htmlFor="edit-title">{t("ideas.field.title")}</Label>
            <Input id="edit-title" className="mt-1.5" value={form.title} onChange={(e) => set("title", e.target.value)} maxLength={200} />
          </div>
          <div>
            <Label htmlFor="edit-desc">{t("ideas.field.description")}</Label>
            <Textarea id="edit-desc" className="mt-1.5 min-h-[70px]" value={form.description} onChange={(e) => set("description", e.target.value)} maxLength={1500} />
          </div>
          <div>
            <Label htmlFor="edit-hook">{t("ideas.field.hook")}</Label>
            <Input id="edit-hook" className="mt-1.5" value={form.hook} onChange={(e) => set("hook", e.target.value)} maxLength={400} />
          </div>
          <div>
            <Label htmlFor="edit-angle">{t("ideas.field.angle")}</Label>
            <Textarea id="edit-angle" className="mt-1.5 min-h-[60px]" value={form.angle} onChange={(e) => set("angle", e.target.value)} maxLength={600} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>{t("ideas.field.platform")}</Label>
              <Select value={form.platform || "none"} onValueChange={(v) => set("platform", v === "none" ? "" : v)}>
                <SelectTrigger className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("ideas.edit.notSet")}</SelectItem>
                  {PLATFORMS.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="edit-format">{t("ideas.field.format")}</Label>
              <Input id="edit-format" className="mt-1.5" value={form.format} onChange={(e) => set("format", e.target.value)} maxLength={60} />
            </div>
            <div>
              <Label>{t("ideas.field.effort")}</Label>
              <Select value={form.effort} onValueChange={(v) => set("effort", v)}>
                <SelectTrigger className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">{t("ideas.low")}</SelectItem>
                  <SelectItem value="medium">{t("ideas.medium")}</SelectItem>
                  <SelectItem value="high">{t("ideas.high")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("ideas.field.status")}</Label>
              <Select value={form.status} onValueChange={(v) => set("status", v)}>
                <SelectTrigger className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EDITABLE_STATUS.map((s) => (
                    <SelectItem key={s} value={s}>
                      {t(IDEA_STATUS[s].labelKey)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("ideas.field.relevance")}</Label>
              <Select value={String(form.relevance)} onValueChange={(v) => set("relevance", Number(v))}>
                <SelectTrigger className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {n}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label htmlFor="edit-seasonal">{t("ideas.field.seasonal")}</Label>
              <Input id="edit-seasonal" className="mt-1.5" value={form.seasonal_note} onChange={(e) => set("seasonal_note", e.target.value)} maxLength={200} />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            {t("ideas.editCancel")}
          </Button>
          <Button onClick={() => onSubmit(form)} disabled={busy || form.title.trim().length < 2}>
            {t("ideas.editSave")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
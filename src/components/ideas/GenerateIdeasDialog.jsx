import { useEffect, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { OBJECTIVES, PLATFORMS } from "@/lib/content-meta";
import { useTranslation } from "@/i18n/LanguageProvider";

export default function GenerateIdeasDialog({ open, onOpenChange, brands, campaigns, projects, busy, error, onSubmit }) {
  const t = useTranslation();
  const [form, setForm] = useState({
    brand_id: brands[0]?.id ?? "",
    count: "5",
    platform: "",
    objective: "",
    audience: "",
    topic: "",
    seasonal: "",
    campaign_id: "",
    research_project_id: "",
  });
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  // The dialog mounts before the brand list arrives, so preselect the first brand
  // as soon as one exists instead of leaving the form unusable.
  useEffect(() => {
    if (!open) return;
    setForm((f) => (f.brand_id ? f : { ...f, brand_id: brands[0]?.id ?? "" }));
  }, [open, brands]);

  const submit = (event) => {
    event.preventDefault();
    if (busy || !form.brand_id) return;
    onSubmit({
      brand_id: form.brand_id,
      count: Number(form.count),
      platform: form.platform || undefined,
      objective: form.objective || undefined,
      audience: form.audience || undefined,
      topic: form.topic || undefined,
      seasonal: form.seasonal || undefined,
      campaign_id: form.campaign_id || undefined,
      research_project_id: form.research_project_id || undefined,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("ideas.gen.title")}</DialogTitle>
          <DialogDescription>{t("ideas.genDescription")}</DialogDescription>
        </DialogHeader>

        <form onSubmit={submit} className="grid gap-3">
          <div>
            <Label>{t("ideas.gen.brand")}</Label>
            <Select value={form.brand_id} onValueChange={(v) => set("brand_id", v)}>
              <SelectTrigger className="mt-1.5">
                <SelectValue placeholder={t("ideas.gen.chooseBrand")} />
              </SelectTrigger>
              <SelectContent>
                {brands.map((b) => (
                  <SelectItem key={b.id} value={b.id}>
                    {b.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label>{t("ideas.gen.howMany")}</Label>
              <Select value={form.count} onValueChange={(v) => set("count", v)}>
                <SelectTrigger className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {["3", "5", "7", "10"].map((c) => (
                    <SelectItem key={c} value={c}>
                      {t("ideas.genCountIdeas", { count: Number(c) })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("ideas.field.platform")}</Label>
              <Select value={form.platform || "any"} onValueChange={(v) => set("platform", v === "any" ? "" : v)}>
                <SelectTrigger className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">{t("ideas.gen.bestFit")}</SelectItem>
                  {PLATFORMS.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label>{t("ideas.gen.objective")}</Label>
            <Select value={form.objective || "none"} onValueChange={(v) => set("objective", v === "none" ? "" : v)}>
              <SelectTrigger className="mt-1.5">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("ideas.gen.useBrandObjectives")}</SelectItem>
                {OBJECTIVES.map((o) => (
                  <SelectItem key={o} value={o}>
                    {o}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="idea-topic">{t("ideas.gen.topic")}</Label>
            <Input
              id="idea-topic"
              className="mt-1.5"
              value={form.topic}
              onChange={(e) => set("topic", e.target.value)}
              placeholder={t("ideas.gen.topicPlaceholder")}
              maxLength={400}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label htmlFor="idea-audience">{t("ideas.gen.audience")}</Label>
              <Input
                id="idea-audience"
                className="mt-1.5"
                value={form.audience}
                onChange={(e) => set("audience", e.target.value)}
                placeholder={t("ideas.gen.audiencePlaceholder")}
                maxLength={300}
              />
            </div>
            <div>
              <Label htmlFor="idea-seasonal">{t("ideas.gen.seasonal")}</Label>
              <Input
                id="idea-seasonal"
                className="mt-1.5"
                value={form.seasonal}
                onChange={(e) => set("seasonal", e.target.value)}
                placeholder={t("ideas.gen.seasonalPlaceholder")}
                maxLength={200}
              />
            </div>
          </div>

          {projects.length > 0 && (
            <div>
              <Label>{t("ideas.gen.groundInResearch")}</Label>
              <Select
                value={form.research_project_id || "none"}
                onValueChange={(v) => set("research_project_id", v === "none" ? "" : v)}
              >
                <SelectTrigger className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("ideas.gen.noResearch")}</SelectItem>
                  {projects
                    .filter((p) => p.status === "completed")
                    .map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {campaigns.length > 0 && (
            <div>
              <Label>{t("ideas.gen.campaign")}</Label>
              <Select value={form.campaign_id || "none"} onValueChange={(v) => set("campaign_id", v === "none" ? "" : v)}>
                <SelectTrigger className="mt-1.5">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("ideas.gen.noCampaign")}</SelectItem>
                  {campaigns.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
              {t("ideas.genCancel")}
            </Button>
            <Button type="submit" disabled={busy || !form.brand_id} className="gap-1.5">
              {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
              {t("ideas.genSubmit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
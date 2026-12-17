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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { LANGUAGES } from "@/lib/content-meta";
import { createBrand, updateBrand } from "@/lib/server-fns";
import { SUPPORTED_LANGUAGES } from "@/i18n";
import { useTranslation } from "@/i18n/LanguageProvider";

const listToText = (value) => (Array.isArray(value) ? value.join(", ") : "");
const textToList = (value) =>
  value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

/** Language names are shown in their own language, never in the current interface language. */
const nativeName = (id) => SUPPORTED_LANGUAGES.find((l) => l.code === id)?.native ?? id;

const EMPTY = {
  name: "",
  description: "",
  industry: "",
  website: "",
  target_audience: "",
  personality: "",
  tone_of_voice: "",
  language: "en",
  content_pillars: "",
  keywords: "",
  restricted_topics: "",
  marketing_objectives: "",
  products_services: "",
  preferred_ctas: "",
  colors: "",
};

function Field({ label, hint, children, className = "" }) {
  return (
    <div className={className}>
      <Label className="text-[12px]">{label}</Label>
      {children}
      {hint && <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export default function BrandDialog({ open, onOpenChange, brand, workspaceId, onSaved }) {
  const t = useTranslation();
  const [form, setForm] = useState(() =>
    brand
      ? {
          ...EMPTY,
          ...brand,
          content_pillars: listToText(brand.content_pillars),
          keywords: listToText(brand.keywords),
          restricted_topics: listToText(brand.restricted_topics),
          preferred_ctas: listToText(brand.preferred_ctas),
          colors: listToText(brand.colors),
        }
      : EMPTY,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e?.target ? e.target.value : e }));

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const payload = {
      name: form.name.trim(),
      description: form.description,
      industry: form.industry,
      website: form.website,
      target_audience: form.target_audience,
      personality: form.personality,
      tone_of_voice: form.tone_of_voice,
      language: form.language,
      content_pillars: textToList(form.content_pillars),
      keywords: textToList(form.keywords),
      restricted_topics: textToList(form.restricted_topics),
      marketing_objectives: form.marketing_objectives,
      products_services: form.products_services,
      preferred_ctas: textToList(form.preferred_ctas),
      colors: textToList(form.colors),
    };
    try {
      const saved = brand
        ? await updateBrand({ data: { id: brand.id, workspace_id: workspaceId, patch: payload } })
        : await createBrand({ data: { workspace_id: workspaceId, ...payload } });
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      setError(err?.message ?? t("brandForm.saveError"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{brand ? t("brandForm.editTitle") : t("brandForm.newTitle")}</DialogTitle>
          <DialogDescription>{t("brandForm.dialogHint")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("brandForm.name")}>
              <Input
                value={form.name}
                onChange={set("name")}
                required
                maxLength={120}
                placeholder={t("brandForm.namePlaceholder")}
              />
            </Field>
            <Field label={t("brandForm.industry")}>
              <Input value={form.industry} onChange={set("industry")} placeholder={t("brandForm.industryPlaceholder")} />
            </Field>
          </div>
          <Field label={t("brandForm.description")}>
            <Textarea
              value={form.description}
              onChange={set("description")}
              rows={2}
              placeholder={t("brandForm.descriptionPlaceholder")}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("brandForm.website")}>
              <Input value={form.website} onChange={set("website")} placeholder="https://" />
            </Field>
            <Field label={t("brandForm.language")}>
              <Select value={form.language} onValueChange={set("language")}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LANGUAGES.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {nativeName(l.id) || l.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <Field label={t("brandForm.audience")}>
            <Textarea
              value={form.target_audience}
              onChange={set("target_audience")}
              rows={2}
              placeholder={t("brandForm.audiencePlaceholder")}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("brandForm.personality")}>
              <Textarea
                value={form.personality}
                onChange={set("personality")}
                rows={2}
                placeholder={t("brandForm.personalityPlaceholder")}
              />
            </Field>
            <Field label={t("brandForm.tone")}>
              <Textarea
                value={form.tone_of_voice}
                onChange={set("tone_of_voice")}
                rows={2}
                placeholder={t("brandForm.tonePlaceholder")}
              />
            </Field>
          </div>
          <Field label={t("brandForm.pillars")} hint={t("brandForm.pillarsHint")}>
            <Input
              value={form.content_pillars}
              onChange={set("content_pillars")}
              placeholder={t("brandForm.pillarsPlaceholder")}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("brandForm.keywords")} hint={t("brandForm.keywordsHint")}>
              <Input value={form.keywords} onChange={set("keywords")} placeholder={t("brandForm.keywordsPlaceholder")} />
            </Field>
            <Field label={t("brandForm.restricted")} hint={t("brandForm.restrictedHint")}>
              <Input
                value={form.restricted_topics}
                onChange={set("restricted_topics")}
                placeholder={t("brandForm.restrictedPlaceholder")}
              />
            </Field>
          </div>
          <Field label={t("brandForm.objectives")}>
            <Textarea
              value={form.marketing_objectives}
              onChange={set("marketing_objectives")}
              rows={2}
              placeholder={t("brandForm.objectivesPlaceholder")}
            />
          </Field>
          <Field label={t("brandForm.products")}>
            <Textarea
              value={form.products_services}
              onChange={set("products_services")}
              rows={2}
              placeholder={t("brandForm.productsPlaceholder")}
            />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("brandForm.ctas")} hint={t("brandForm.ctasHint")}>
              <Input
                value={form.preferred_ctas}
                onChange={set("preferred_ctas")}
                placeholder={t("brandForm.ctasPlaceholder")}
              />
            </Field>
            <Field label={t("brandForm.colors")} hint={t("brandForm.colorsHint")}>
              <Input value={form.colors} onChange={set("colors")} placeholder="#1B1B1F, #C9A227" />
            </Field>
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
            <Button type="submit" disabled={busy || !form.name.trim()}>
              {busy && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
              {brand ? t("brandForm.saveChanges") : t("brandForm.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n/LanguageProvider";
import {
  FORMATS,
  LANGUAGES,
  LENGTHS,
  OBJECTIVES,
  PLATFORMS,
  TONES,
  slugify,
} from "@/lib/content-meta";

const Field = ({ label, children, hint }) => (
  <div>
    <Label className="text-[11.5px] font-medium">{label}</Label>
    {children}
    {hint && <p className="mt-1 text-[10.5px] text-muted-foreground">{hint}</p>}
  </div>
);

export default function StudioForm({
  brands,
  categories,
  campaigns,
  initialBrand,
  initialCampaign,
  onSubmit,
  busy,
  usage,
}) {
  // The generation language starts from the brand's own language, then the user's
  // content-language preference. It stays fully overridable per generation and is
  // independent of the interface language.
  const { t, contentLanguage } = useI18n();
  const [f, setF] = useState({
    brand_id: initialBrand || brands[0]?.id || "",
    platform: "instagram",
    format: "instagram_post",
    objective: OBJECTIVES[0],
    target_audience: "",
    category: "none",
    language: brands[0]?.language || contentLanguage || "en",
    tone: "Friendly",
    length: "medium",
    call_to_action: "",
    variations: "2",
    campaign_id: initialCampaign || "none",
    notes: "",
  });

  const set = (key, value) => setF((prev) => ({ ...prev, [key]: value }));
  const formats = FORMATS.filter((x) => x.platform === f.platform);

  const changePlatform = (platform) => {
    const next = FORMATS.find((x) => x.platform === platform);
    setF((prev) => ({ ...prev, platform, format: next?.id ?? prev.format }));
  };

  const submit = (e) => {
    e.preventDefault();
    onSubmit({
      brand_id: f.brand_id,
      platform: f.platform,
      format: f.format,
      objective: f.objective,
      target_audience: f.target_audience,
      category: f.category === "none" ? "" : f.category,
      language: f.language,
      tone: f.tone,
      length: f.length,
      call_to_action: f.call_to_action,
      variations: Number(f.variations),
      campaign_id: f.campaign_id === "none" ? "" : f.campaign_id,
      notes: f.notes,
    });
  };

  return (
    <form onSubmit={submit} className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center gap-2">
        <span className="grid size-7 place-items-center rounded-lg bg-accent text-accent-foreground">
          <Sparkles className="size-3.5" />
        </span>
        <h2 className="font-display text-sm font-semibold">{t("studio.form.heading")}</h2>
      </div>

      <div className="mt-4 space-y-3">
        <Field label={`${t("studio.form.brand")} *`}>
          <Select value={f.brand_id} onValueChange={(v) => set("brand_id", v)}>
            <SelectTrigger>
              <SelectValue placeholder={t("studio.form.chooseBrand")} />
            </SelectTrigger>
            <SelectContent>
              {brands.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t("studio.form.platform")}>
            <Select value={f.platform} onValueChange={changePlatform}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PLATFORMS.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("studio.form.format")}>
            <Select value={f.format} onValueChange={(v) => set("format", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {formats.map((x) => (
                  <SelectItem key={x.id} value={x.id}>
                    {t(`contentMeta.format.${x.id}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>

        <Field label={t("studio.form.objective")}>
          <Select value={f.objective} onValueChange={(v) => set("objective", v)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {OBJECTIVES.map((o) => (
                <SelectItem key={o} value={o}>
                  {t(`contentMeta.objective.${slugify(o)}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label={t("studio.form.audience")} hint={t("studio.form.audienceHint")}>
          <Input
            value={f.target_audience}
            onChange={(e) => set("target_audience", e.target.value)}
            placeholder={t("studio.form.audiencePlaceholder")}
          />
        </Field>

        <Field label={t("studio.form.category")}>
          <Select value={f.category} onValueChange={(v) => set("category", v)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">{t("studio.form.noCategory")}</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c.id} value={c.name}>
                  {c.name}
                  {c.review_required ? t("studioForm.reviewSuffix") : ""}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t("studio.form.language")}>
            <Select value={f.language} onValueChange={(v) => set("language", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LANGUAGES.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {l.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("studio.form.tone")}>
            <Select value={f.tone} onValueChange={(v) => set("tone", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TONES.map((tone) => (
                  <SelectItem key={tone} value={tone}>
                    {t(`contentMeta.tone.${slugify(tone)}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label={t("studio.form.length")}>
            <Select value={f.length} onValueChange={(v) => set("length", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LENGTHS.map((l) => (
                  <SelectItem key={l.id} value={l.id}>
                    {t(`contentMeta.length.${l.id}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("studio.form.variations")}>
            <Select value={f.variations} onValueChange={(v) => set("variations", v)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {["1", "2", "3"].map((n) => (
                  <SelectItem key={n} value={n}>
                    {n}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>

        <Field label={t("studio.form.cta")} hint={t("studio.form.ctaHint")}>
          <Input
            value={f.call_to_action}
            onChange={(e) => set("call_to_action", e.target.value)}
            placeholder={t("studio.form.ctaPlaceholder")}
          />
        </Field>

        <Field label={t("studio.form.campaign")}>
          <Select value={f.campaign_id} onValueChange={(v) => set("campaign_id", v)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">{t("studio.form.noCampaign")}</SelectItem>
              {campaigns.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field label={t("studio.form.notes")} hint={t("studio.form.notesHint")}>
          <Textarea
            value={f.notes}
            onChange={(e) => set("notes", e.target.value)}
            rows={2}
            placeholder={t("studio.form.notesPlaceholder")}
          />
        </Field>
      </div>

      <Button type="submit" className="mt-4 w-full rounded-full" disabled={busy || !f.brand_id}>
        {busy ? <Loader2 className="mr-1.5 size-4 animate-spin" /> : <Sparkles className="mr-1.5 size-4" />}
        {busy ? t("studioForm.generating") : t("studioForm.generate")}
      </Button>
      {usage && (
        <p className="mt-2 text-center text-[10.5px] text-muted-foreground">
          {t("studioForm.usageLeft", { remaining: usage.remaining, limit: usage.limit })}
        </p>
      )}
    </form>
  );
}
import { useState } from "react";
import { Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LANGUAGES } from "@/lib/content-meta";
import { RESEARCH_PLATFORMS } from "@/lib/research-meta";
import { RESEARCH_DATE_RANGES, RESEARCH_RANGE_KEYS } from "@/components/research/research-presentation";
import { useTranslation } from "@/i18n/LanguageProvider";

export default function ResearchForm({ brands, busy, error, onSubmit, onCancel }) {
  const t = useTranslation();
  const [form, setForm] = useState({
    name: "",
    niche: "",
    keywords: "",
    audience: "",
    market: "",
    language: "en",
    platform: "instagram",
    objective: "",
    date_range: "Last 90 days",
    mode: "live",
    brand_id: brands[0]?.id ?? "",
  });

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

  const submit = (event) => {
    event.preventDefault();
    if (busy || form.niche.trim().length < 2) return;
    onSubmit({
      ...form,
      name: form.name.trim() || `${form.niche.trim()} research`,
      keywords: form.keywords
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean)
        .slice(0, 12),
      brand_id: form.brand_id || undefined,
    });
  };

  return (
    <form onSubmit={submit} className="rounded-xl border border-border bg-card p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="niche">{t("research.form.niche")}</Label>
          <Input
            id="niche"
            className="mt-1.5"
            value={form.niche}
            onChange={(e) => set("niche", e.target.value)}
            placeholder={t("research.form.nichePlaceholder")}
            maxLength={160}
            required
          />
        </div>
        <div>
          <Label htmlFor="name">{t("research.form.name")}</Label>
          <Input
            id="name"
            className="mt-1.5"
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
            placeholder={t("research.form.namePlaceholder")}
            maxLength={120}
          />
        </div>
        <div>
          <Label htmlFor="keywords">{t("research.form.keywords")}</Label>
          <Input
            id="keywords"
            className="mt-1.5"
            value={form.keywords}
            onChange={(e) => set("keywords", e.target.value)}
            placeholder={t("research.form.keywordsPlaceholder")}
            maxLength={300}
          />
        </div>
        <div>
          <Label htmlFor="audience">{t("research.form.audience")}</Label>
          <Input
            id="audience"
            className="mt-1.5"
            value={form.audience}
            onChange={(e) => set("audience", e.target.value)}
            placeholder={t("research.form.audiencePlaceholder")}
            maxLength={400}
          />
        </div>
        <div>
          <Label htmlFor="market">{t("research.form.market")}</Label>
          <Input
            id="market"
            className="mt-1.5"
            value={form.market}
            onChange={(e) => set("market", e.target.value)}
            placeholder={t("research.form.marketPlaceholder")}
            maxLength={80}
          />
        </div>
        <div>
          <Label>{t("research.form.platformFocus")}</Label>
          <Select value={form.platform} onValueChange={(v) => set("platform", v)}>
            <SelectTrigger className="mt-1.5">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RESEARCH_PLATFORMS.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.labelKey ? t(p.labelKey) : p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>{t("research.form.language")}</Label>
          <Select value={form.language} onValueChange={(v) => set("language", v)}>
            <SelectTrigger className="mt-1.5">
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
        </div>
        <div>
          <Label>{t("research.form.dateRange")}</Label>
          <Select value={form.date_range} onValueChange={(v) => set("date_range", v)}>
            <SelectTrigger className="mt-1.5">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RESEARCH_DATE_RANGES.map((r) => (
                <SelectItem key={r} value={r}>
                  {t(RESEARCH_RANGE_KEYS[r])}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div>
          <Label>{t("research.form.brand")}</Label>
          <Select value={form.brand_id} onValueChange={(v) => set("brand_id", v)}>
            <SelectTrigger className="mt-1.5">
              <SelectValue placeholder={t("research.form.noBrand")} />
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
        <div className="sm:col-span-2">
          <Label htmlFor="objective">{t("research.form.objective")}</Label>
          <Textarea
            id="objective"
            className="mt-1.5 min-h-[60px]"
            value={form.objective}
            onChange={(e) => set("objective", e.target.value)}
            placeholder={t("research.form.objectivePlaceholder")}
            maxLength={300}
          />
        </div>
        <div className="sm:col-span-2">
          <Label>{t("research.form.mode")}</Label>
          <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
            {[
              {
                id: "live",
                titleKey: "research.mode.liveTitle",
                bodyKey: "research.mode.liveBody",
              },
              {
                id: "ideation",
                titleKey: "research.mode.ideationTitle",
                bodyKey: "research.mode.ideationBody",
              },
            ].map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => set("mode", option.id)}
                className={`rounded-lg border p-2.5 text-left transition-colors ${
                  form.mode === option.id ? "border-primary bg-accent" : "border-border hover:bg-muted/60"
                }`}
              >
                <span className="block text-[12.5px] font-medium">{t(option.titleKey)}</span>
                <span className="mt-0.5 block text-[11px] leading-snug text-muted-foreground">{t(option.bodyKey)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <p className="mt-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">{error}</p>}

      <div className="mt-3 flex items-center gap-2">
        <Button type="submit" size="sm" disabled={busy || form.niche.trim().length < 2} className="gap-1.5">
          {busy ? <Loader2 className="size-3.5 animate-spin" /> : <Search className="size-3.5" />}
          {t("research.form.run")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel} disabled={busy}>
          {t("research.form.cancel")}
        </Button>
        <span className="text-[11px] text-muted-foreground">{t("research.form.aiAction")}</span>
      </div>
    </form>
  );
}
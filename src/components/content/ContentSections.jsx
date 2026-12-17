import { Loader2, Wand2 } from "lucide-react";
import { platformLabel, slugify } from "@/lib/content-meta";
import { useTranslation } from "@/i18n/LanguageProvider";

function Section({ label, section, onRegenerate, active, children }) {
  const t = useTranslation();
  return (
    <div>
      <div className="flex items-center gap-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
        {onRegenerate && (
          <button
            type="button"
            onClick={() => onRegenerate(section)}
            disabled={!!active}
            title={t("content.regenerate", { section: label.toLowerCase() })}
            className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-primary disabled:opacity-40"
          >
            {active === section ? <Loader2 className="size-3 animate-spin" /> : <Wand2 className="size-3" />}
          </button>
        )}
      </div>
      <div className="mt-1">{children}</div>
    </div>
  );
}

export default function ContentSections({ item, onRegenerate, active }) {
  const t = useTranslation();
  return (
    <div className="space-y-3.5">
      <p className="text-[11px] text-muted-foreground">
        {platformLabel(item.platform)} · {t(`contentMeta.format.${item.format}`)}
        {item.tone ? ` · ${t("contentMeta.tone." + slugify(item.tone))}` : ""}
      </p>

      {item.hook && (
        <Section label={t("content.hook")} section="hook" onRegenerate={onRegenerate} active={active}>
          <p className="whitespace-pre-wrap text-[13px] font-medium leading-relaxed">{item.hook}</p>
        </Section>
      )}

      {item.body && (
        <Section label={t("content.body")} section="body" onRegenerate={onRegenerate} active={active}>
          <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-foreground/90">{item.body}</p>
        </Section>
      )}

      {item.video_scenes?.length > 0 && (
        <Section label={t("content.scenes")}>
          <ol className="space-y-1 text-[12.5px] leading-relaxed text-foreground/85">
            {item.video_scenes.map((scene, i) => (
              <li key={i} className="flex gap-2">
                <span className="font-mono text-[10px] text-primary">{String(i + 1).padStart(2, "0")}</span>
                <span>{scene}</span>
              </li>
            ))}
          </ol>
        </Section>
      )}

      {item.caption && (
        <Section label={t("content.caption")} section="caption" onRegenerate={onRegenerate} active={active}>
          <p className="whitespace-pre-wrap rounded-lg bg-muted/50 p-3 text-[12.5px] leading-relaxed">{item.caption}</p>
        </Section>
      )}

      {item.hashtags?.length > 0 && (
        <Section label={t("content.hashtags")} section="hashtags" onRegenerate={onRegenerate} active={active}>
          <div className="flex flex-wrap gap-1">
            {item.hashtags.map((tag) => (
              <span key={tag} className="rounded-full bg-accent px-2 py-0.5 text-[10.5px] text-accent-foreground">
                {tag.startsWith("#") ? tag : `#${tag}`}
              </span>
            ))}
          </div>
        </Section>
      )}

      {item.call_to_action && (
        <Section label={t("content.cta")} section="call_to_action" onRegenerate={onRegenerate} active={active}>
          <p className="text-[12.5px] font-medium">{item.call_to_action}</p>
        </Section>
      )}

      {item.visual_notes && (
        <Section label={t("content.visual")} section="visual_notes" onRegenerate={onRegenerate} active={active}>
          <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-muted-foreground">{item.visual_notes}</p>
        </Section>
      )}

      {item.suggested_format && (
        <p className="text-[11px] text-muted-foreground">
          {t("content.suggestedFormat")} <span className="text-foreground/80">{item.suggested_format}</span>
        </p>
      )}

      {item.requires_verification && (
        <div className="rounded-lg border border-[hsl(43_85%_82%)] bg-[hsl(43_95%_96%)] px-3 py-2 text-[11.5px] leading-relaxed text-[hsl(35_75%_28%)] dark:border-[hsl(35_45%_30%)] dark:bg-[hsl(35_40%_14%)] dark:text-[hsl(43_90%_80%)]">
          <strong className="font-semibold">{t("content.verifyTitle")}</strong>{" "}
          {item.fact_check_note || t("content.verifyFallback")}
        </div>
      )}
    </div>
  );
}
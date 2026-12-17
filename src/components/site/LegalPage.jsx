import { Link } from "@tanstack/react-router";
import { AlertTriangle } from "lucide-react";
import { LEGAL_DOCS } from "@/lib/legal";
import { useI18n } from "@/i18n/LanguageProvider";

const OTHERS = [
  { key: "privacy", to: "/privacy", labelKey: "site.privacy" },
  { key: "terms", to: "/terms", labelKey: "site.terms" },
  { key: "cookies", to: "/cookies", labelKey: "site.cookies" },
  { key: "imprint", to: "/imprint", labelKey: "site.imprint" },
];

/**
 * Legal documents are authored in English only. The page chrome and the notices are
 * translated; when the interface is not English the reader is told, explicitly, that
 * the English text prevails and that no translation has been legally reviewed.
 */
export default function LegalPage({ docKey }) {
  const doc = LEGAL_DOCS[docKey];
  const { t, language } = useI18n();
  const translated = language !== "en";

  return (
    <section className="container-page max-w-3xl py-14 sm:py-20">
      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">{t("site.colLegal")}</p>
      <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight">{doc.title}</h1>
      <p className="mt-1.5 text-[11px] uppercase tracking-wider text-muted-foreground">
        {t("legal.lastUpdated")}: {doc.updated}
      </p>

      <div className="mt-6 flex gap-3 rounded-xl border border-[hsl(43_85%_82%)] bg-[hsl(43_95%_96%)] px-4 py-3 text-[12.5px] leading-relaxed text-[hsl(35_75%_28%)] dark:border-[hsl(35_45%_30%)] dark:bg-[hsl(35_40%_14%)] dark:text-[hsl(43_90%_80%)]">
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
        <div className="space-y-1.5">
          <p>{t("legal.placeholder")}</p>
          {translated && (
            <>
              <p>{t("legal.reviewNotice")}</p>
              <p className="font-semibold">
                {t("legal.englishPrevails")} · {t("legal.machineTranslated")}
              </p>
            </>
          )}
        </div>
      </div>

      <p className="mt-6 text-[14px] leading-relaxed text-muted-foreground">{doc.intro}</p>

      <div className="mt-8 space-y-6">
        {doc.sections.map((section) => (
          <div key={section.heading}>
            <h2 className="font-display text-[15px] font-semibold">{section.heading}</h2>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-muted-foreground">{section.body}</p>
          </div>
        ))}
      </div>

      <div className="mt-10 flex flex-wrap gap-2 border-t border-border pt-6">
        {OTHERS.filter((o) => o.key !== docKey).map((o) => (
          <Link
            key={o.key}
            to={o.to}
            className="rounded-full border border-border px-3 py-1.5 text-[12px] font-medium text-foreground/80 transition-colors hover:border-primary/40 hover:text-primary"
          >
            {t(o.labelKey)}
          </Link>
        ))}
        <Link
          to="/contact"
          className="rounded-full border border-border px-3 py-1.5 text-[12px] font-medium text-foreground/80 transition-colors hover:border-primary/40 hover:text-primary"
        >
          {t("site.contact")}
        </Link>
      </div>
    </section>
  );
}
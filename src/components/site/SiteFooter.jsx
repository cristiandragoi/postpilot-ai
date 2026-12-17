import { Link } from "@tanstack/react-router";
import Logo from "@/components/Logo";
import LanguageSelector from "@/components/i18n/LanguageSelector";
import { useI18n } from "@/i18n/LanguageProvider";

const COLUMNS = [
  {
    titleKey: "site.colProduct",
    links: [
      { labelKey: "site.features", to: "/features" },
      { labelKey: "site.aiContentStudio", to: "/ai-content-studio" },
      { labelKey: "site.socialMediaManagement", to: "/social-media-management" },
      { labelKey: "site.pricing", to: "/pricing" },
    ],
  },
  {
    titleKey: "site.colSolutions",
    links: [
      { labelKey: "site.creators", to: "/solutions/creators" },
      { labelKey: "site.businesses", to: "/solutions/businesses" },
      { labelKey: "site.agencies", to: "/solutions/agencies" },
      { labelKey: "site.faq", to: "/faq" },
    ],
  },
  {
    titleKey: "site.colCompany",
    links: [
      { labelKey: "site.about", to: "/about" },
      { labelKey: "site.contact", to: "/contact" },
      { labelKey: "site.createAccount", to: "/register" },
      { labelKey: "site.signIn", to: "/login" },
    ],
  },
  {
    titleKey: "site.colLegal",
    links: [
      { labelKey: "site.privacy", to: "/privacy" },
      { labelKey: "site.terms", to: "/terms" },
      { labelKey: "site.cookies", to: "/cookies" },
      { labelKey: "site.dataDeletion", to: "/data-deletion" },
      { labelKey: "site.imprint", to: "/imprint" },
    ],
  },
];

export default function SiteFooter() {
  const { t } = useI18n();

  return (
    <footer className="border-t border-border bg-muted/30">
      <div className="container-page py-14">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(4,1fr)]">
          <div className="max-w-xs">
            <Logo />
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{t("site.tagline")}</p>
            <div className="mt-5">
              <LanguageSelector />
            </div>
          </div>
          {COLUMNS.map((col) => (
            <div key={col.titleKey}>
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                {t(col.titleKey)}
              </h3>
              <ul className="mt-4 space-y-2.5">
                {col.links.map((l) => (
                  <li key={l.to + l.labelKey}>
                    <Link to={l.to} className="text-sm text-foreground/80 transition-colors hover:text-primary">
                      {t(l.labelKey)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <div className="mt-12 flex flex-col gap-3 border-t border-border pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>{t("site.rights", { year: new Date().getFullYear() })}</p>
          <p>{t("site.development")}</p>
        </div>
      </div>
    </footer>
  );
}
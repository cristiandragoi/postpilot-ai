import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import Logo from "@/components/Logo";
import ThemeToggle from "@/components/site/ThemeToggle";
import LanguageSelector from "@/components/i18n/LanguageSelector";
import { useAuth } from "@/lib/AuthContext";
import { useI18n } from "@/i18n/LanguageProvider";

const LINKS = [
  { labelKey: "site.features", to: "/features" },
  { labelKey: "site.pricing", to: "/pricing" },
  { labelKey: "site.about", to: "/about" },
  { labelKey: "site.faq", to: "/faq" },
];

const SOLUTIONS = [
  { labelKey: "site.creators", hintKey: "site.creatorsHint", to: "/solutions/creators" },
  { labelKey: "site.businesses", hintKey: "site.businessesHint", to: "/solutions/businesses" },
  { labelKey: "site.agencies", hintKey: "site.agenciesHint", to: "/solutions/agencies" },
];

export default function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [solutions, setSolutions] = useState(false);
  const { isAuthenticated, isLoadingAuth } = useAuth();
  const { t } = useI18n();

  return (
    <header className="sticky top-0 z-50 border-b border-border/70 bg-background/85 backdrop-blur-xl">
      <div className="container-page flex h-16 items-center gap-6">
        <Logo />

        <nav className="hidden items-center gap-1 md:flex">
          {LINKS.slice(0, 2).map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              activeProps={{ className: "text-foreground" }}
            >
              {t(l.labelKey)}
            </Link>
          ))}
          <div className="relative" onMouseLeave={() => setSolutions(false)}>
            <button
              type="button"
              onMouseEnter={() => setSolutions(true)}
              onClick={() => setSolutions((v) => !v)}
              className="flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              aria-expanded={solutions}
            >
              {t("site.solutions")}
              <ChevronDown className="size-3.5 opacity-60" />
            </button>
            {solutions && (
              <div className="absolute left-0 top-full w-64 rounded-xl border border-border bg-popover p-1.5 shadow-xl shadow-black/5">
                {SOLUTIONS.map((s) => (
                  <Link
                    key={s.to}
                    to={s.to}
                    onClick={() => setSolutions(false)}
                    className="block rounded-lg px-3 py-2.5 transition-colors hover:bg-muted"
                  >
                    <span className="block text-sm font-medium text-foreground">{t(s.labelKey)}</span>
                    <span className="block text-xs text-muted-foreground">{t(s.hintKey)}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
          {LINKS.slice(2).map((l) => (
            <Link
              key={l.to}
              to={l.to}
              className="rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              activeProps={{ className: "text-foreground" }}
            >
              {t(l.labelKey)}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <LanguageSelector compact className="sm:hidden" />
          <LanguageSelector className="hidden sm:inline-flex" />
          <ThemeToggle className="hidden sm:inline-flex" />
          {!isLoadingAuth && isAuthenticated ? (
            <Button asChild size="sm" className="rounded-full px-4">
              <Link to="/dashboard">{t("site.openWorkspace")}</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm" className="hidden rounded-full sm:inline-flex">
                <Link to="/login">{t("site.signIn")}</Link>
              </Button>
              <Button asChild size="sm" className="rounded-full px-4">
                <Link to="/register">{t("site.signUp")}</Link>
              </Button>
            </>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            onClick={() => setOpen((v) => !v)}
            aria-label={t("site.toggleMenu")}
          >
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </Button>
        </div>
      </div>

      {open && (
        <div className="border-t border-border bg-background md:hidden">
          <div className="container-page flex flex-col gap-1 py-4">
            {[...LINKS.slice(0, 2), ...SOLUTIONS, ...LINKS.slice(2)].map((l) => (
              <Link
                key={l.to}
                to={l.to}
                onClick={() => setOpen(false)}
                className="rounded-lg px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
              >
                {t(l.labelKey)}
              </Link>
            ))}
            <Link
              to="/login"
              onClick={() => setOpen(false)}
              className="rounded-lg px-3 py-2.5 text-sm font-medium text-foreground hover:bg-muted"
            >
              {t("site.signIn")}
            </Link>
            <div className="mt-2 flex items-center justify-between border-t border-border pt-3">
              <span className="text-xs font-medium text-muted-foreground">{t("language.current")}</span>
              <LanguageSelector />
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n/LanguageProvider";

export function NotFound({ children }) {
  const t = useTranslation();
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 py-24 text-center">
      <p className="text-6xl font-semibold tracking-tight">404</p>
      <p className="text-muted-foreground">{children ?? t("fallback.notFoundBody")}</p>
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => window.history.back()}>
          {t("fallback.goBack")}
        </Button>
        <Button asChild>
          <Link to="/">{t("fallback.startOver")}</Link>
        </Button>
      </div>
    </div>
  );
}
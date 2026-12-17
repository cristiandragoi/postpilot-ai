import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Menu, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import AppSidebar from "@/components/app/AppSidebar";
import NotificationBell from "@/components/app/NotificationBell";
import ThemeToggle from "@/components/site/ThemeToggle";
import LanguageSelector from "@/components/i18n/LanguageSelector";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { useI18n } from "@/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

export default function AppShell({ children }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { workspace, loading, error, reload } = useWorkspace();
  const { t } = useI18n();

  return (
    <div className="min-h-screen bg-muted/25">
      <AppSidebar
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((v) => !v)}
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
      />

      <div className={cn("flex min-h-screen flex-col transition-[padding] duration-300", collapsed ? "lg:pl-[76px]" : "lg:pl-[264px]")}>
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-xl sm:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileOpen(true)} aria-label={t("app.openNav")}>
            <Menu className="size-5" />
          </Button>
          <div className="min-w-0">
            {loading ? (
              <Skeleton className="h-4 w-40" />
            ) : (
              <p className="truncate font-display text-sm font-semibold">{workspace?.name ?? t("common.workspace")}</p>
            )}
            <p className="hidden text-[11px] text-muted-foreground sm:block">
              {workspace?.plan
                ? t("app.planSuffix", { plan: workspace.plan })
                : t("common.workspace")}{" "}
              · {workspace?.timezone ?? "Europe/Berlin"}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <LanguageSelector compact className="sm:hidden" />
            <LanguageSelector className="hidden sm:inline-flex" />
            <NotificationBell />
            <ThemeToggle />
            <Button asChild size="sm" className="rounded-full">
              <Link to="/studio">
                <Plus className="mr-1 size-3.5" />
                <span className="hidden sm:inline">{t("app.newContent")}</span>
              </Link>
            </Button>
          </div>
        </header>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {error ? (
            <div className="mx-auto max-w-md rounded-2xl border border-destructive/30 bg-destructive/5 p-6 text-center">
              <p className="font-display text-sm font-semibold">{t("app.loadFailed")}</p>
              <p className="mt-1.5 text-xs text-muted-foreground">{error}</p>
              <Button size="sm" variant="outline" className="mt-4" onClick={reload}>
                {t("common.retry")}
              </Button>
            </div>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
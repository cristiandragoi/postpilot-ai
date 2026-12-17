import { Link, useRouterState } from "@tanstack/react-router";
import { Globe, LogOut, PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import Logo from "@/components/Logo";
import LanguageSelector from "@/components/i18n/LanguageSelector";
import { NAV_GROUPS } from "@/components/app/nav-config";
import { useAuth } from "@/lib/AuthContext";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { useI18n } from "@/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

export default function AppSidebar({ collapsed, onToggleCollapse, mobileOpen, onClose }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { role } = useWorkspace();
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const isAdmin = user?.role === "admin";

  const width = collapsed ? "lg:w-[76px]" : "lg:w-[264px]";

  return (
    <>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 bg-foreground/30 backdrop-blur-sm lg:hidden" onClick={onClose} />
      )}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-50 flex w-[268px] flex-col border-r border-sidebar-border bg-sidebar transition-all duration-300",
          width,
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        )}
      >
        <div className={cn("flex h-16 items-center gap-2 border-b border-sidebar-border px-4", collapsed && "lg:justify-center lg:px-2")}>
          <Logo showWord={!collapsed} size="sm" />
          <Button variant="ghost" size="icon" className="ml-auto lg:hidden" onClick={onClose} aria-label={t("app.closeNav")}>
            <X className="size-4" />
          </Button>
        </div>

        <nav className="scrollbar-thin flex-1 overflow-y-auto px-2.5 py-4">
          {NAV_GROUPS.filter((g) => !g.adminOnly || isAdmin).map((group) => (
            <div key={group.labelKey} className="mb-5">
              {!collapsed && (
                <p className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-sidebar-foreground/50">
                  {t(group.labelKey)}
                </p>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = item.to && pathname === item.to;
                  const label = t(item.labelKey);
                  if (item.soon) {
                    return (
                      <div
                        key={item.labelKey}
                        title={t("app.soonHint", { label })}
                        className={cn(
                          "flex cursor-default items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-sidebar-foreground/45",
                          collapsed && "lg:justify-center lg:px-0",
                        )}
                      >
                        <Icon className="size-4 shrink-0" />
                        {!collapsed && (
                          <>
                            <span className="truncate">{label}</span>
                            <span className="ml-auto shrink-0 rounded-full border border-sidebar-border px-1.5 py-0.5 text-[9px] font-medium uppercase tracking-wide">
                              {t("common.soon")}
                            </span>
                          </>
                        )}
                      </div>
                    );
                  }
                  return (
                    <Link
                      key={item.labelKey}
                      to={item.to}
                      search={item.search}
                      onClick={onClose}
                      title={collapsed ? label : undefined}
                      className={cn(
                        "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
                        active
                          ? "bg-sidebar-accent text-sidebar-accent-foreground"
                          : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                        collapsed && "lg:justify-center lg:px-0",
                      )}
                    >
                      <Icon className="size-4 shrink-0" />
                      {!collapsed && <span className="truncate">{label}</span>}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-sidebar-border p-2.5">
          <div className={cn("mb-1 flex items-center gap-1", collapsed && "lg:justify-center")}>
            <LanguageSelector compact={collapsed} className={cn("justify-start text-sidebar-foreground", !collapsed && "w-full")} />
          </div>
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            title={t("app.visitWebsite")}
            className={cn(
              "mb-1 flex items-center gap-2.5 rounded-lg px-2 py-2 text-[13px] font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
              collapsed && "lg:justify-center lg:px-0",
            )}
          >
            <Globe className="size-4 shrink-0" />
            {!collapsed && <span>{t("app.visitWebsite")}</span>}
          </a>
          <Button
            variant="ghost"
            size="sm"
            onClick={onToggleCollapse}
            className={cn("mb-1 hidden w-full justify-start gap-2.5 text-sidebar-foreground lg:flex", collapsed && "lg:justify-center")}
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            {!collapsed && <span className="text-[13px]">{t("app.collapse")}</span>}
          </Button>
          <div className={cn("flex items-center gap-2.5 rounded-lg px-2 py-2", collapsed && "lg:justify-center lg:px-0")}>
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
              {(user?.full_name || user?.email || "?").slice(0, 2).toUpperCase()}
            </span>
            {!collapsed && (
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-medium text-sidebar-foreground">
                  {user?.full_name || t("common.member")}
                </p>
                <p className="truncate text-[11px] text-sidebar-foreground/60">{role ?? t("common.member")}</p>
              </div>
            )}
            <Button
              variant="ghost"
              size="icon"
              className={cn("size-7 shrink-0", collapsed && "lg:hidden")}
              onClick={() => logout()}
              aria-label={t("app.signOut")}
            >
              <LogOut className="size-3.5" />
            </Button>
          </div>
        </div>
      </aside>
    </>
  );
}
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Bell, CheckCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useWorkspace } from "@/lib/WorkspaceContext";
import {
  listWorkspaceNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/notification-fns";
import { formatWhen } from "@/lib/social/format";
import { useTranslation } from "@/i18n/LanguageProvider";

const TONE = {
  publication_succeeded: "text-[hsl(150_60%_30%)] dark:text-[hsl(150_60%_70%)]",
  publication_failed: "text-destructive",
  retry_exhausted: "text-destructive",
  scheduler_unavailable: "text-destructive",
  delivery_uncertain: "text-[hsl(35_85%_38%)] dark:text-[hsl(43_95%_72%)]",
  reconnection_required: "text-[hsl(35_85%_38%)] dark:text-[hsl(43_95%_72%)]",
  credential_expiring: "text-[hsl(35_85%_38%)] dark:text-[hsl(43_95%_72%)]",
};

export default function NotificationBell() {
  const t = useTranslation();
  const { workspace } = useWorkspace();
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);

  const load = async () => {
    if (!workspace?.id) return;
    const result = await listWorkspaceNotifications({ data: { workspace_id: workspace.id, limit: 25 } });
    setItems(result.items);
    setUnread(result.unread);
  };

  useEffect(() => {
    load().catch(() => {});
    const timer = setInterval(() => load().catch(() => {}), 60_000);
    return () => clearInterval(timer);
  }, [workspace?.id]);

  useEffect(() => {
    if (open) load().catch(() => {});
  }, [open]);

  async function readOne(item) {
    if (!item.read) {
      await markNotificationRead({ data: { workspace_id: workspace.id, id: item.id } }).catch(() => {});
      await load().catch(() => {});
    }
    setOpen(false);
  }

  async function readAll() {
    await markAllNotificationsRead({ data: { workspace_id: workspace.id } }).catch(() => {});
    await load().catch(() => {});
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={t("notifications.title")}>
          <Bell className="size-4" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-4 text-primary-foreground">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b border-border px-3 py-2">
          <p className="font-display text-[12.5px] font-semibold">{t("notifications.title")}</p>
          {unread > 0 && (
            <Button variant="ghost" size="sm" className="h-7 text-[11px]" onClick={readAll}>
              <CheckCheck className="mr-1 size-3" />
              {t("notifications.markAllRead")}
            </Button>
          )}
        </div>
        <div className="max-h-80 overflow-y-auto scrollbar-thin">
          {items.length === 0 ? (
            <p className="px-3 py-6 text-center text-[11.5px] text-muted-foreground">{t("notifications.empty")}</p>
          ) : (
            items.map((item) => (
              <Link
                key={item.id}
                to={item.link}
                onClick={() => readOne(item)}
                className="block border-b border-border/60 px-3 py-2.5 last:border-0 hover:bg-muted/60"
              >
                <div className="flex items-start gap-2">
                  <span
                    className={`mt-1 size-1.5 shrink-0 rounded-full ${item.read ? "bg-transparent" : "bg-primary"} ${
                      TONE[item.type] ?? ""
                    }`}
                  />
                  <div className="min-w-0">
                    <p className={`text-[12px] font-medium ${item.read ? "text-muted-foreground" : ""}`}>{item.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">{item.body}</p>
                    <p className="mt-1 text-[10.5px] text-muted-foreground/80">{formatWhen(item.created_date)}</p>
                  </div>
                </div>
              </Link>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}
import { useState } from "react";
import { MessageSquarePlus, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDateTime } from "@/lib/content-text";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n/LanguageProvider";

export default function ConversationList({
  conversations,
  activeId,
  loading,
  timezone,
  onSelect,
  onNew,
  onRename,
  onDelete,
}) {
  const t = useTranslation();
  const [editing, setEditing] = useState(null);
  const [title, setTitle] = useState("");
  const [removing, setRemoving] = useState(null);
  const [busy, setBusy] = useState(false);

  const submitRename = async () => {
    if (!editing || !title.trim()) return;
    setBusy(true);
    try {
      await onRename(editing.id, title.trim());
      setEditing(null);
    } finally {
      setBusy(false);
    }
  };

  const submitDelete = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await onDelete(removing.id);
      setRemoving(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{t("command.conversations")}</p>
        <Button size="sm" variant="ghost" className="h-7 gap-1 px-2 text-xs" onClick={onNew}>
          <MessageSquarePlus className="size-3.5" />
          {t("command.new")}
        </Button>
      </div>

      <div className="scrollbar-thin flex-1 overflow-y-auto p-2">
        {loading ? (
          <div className="space-y-2 p-1">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-12 rounded-lg" />
            ))}
          </div>
        ) : conversations.length === 0 ? (
          <p className="px-2 py-6 text-center text-[12px] leading-relaxed text-muted-foreground">
            {t("command.noConversations")}
          </p>
        ) : (
          conversations.map((c) => (
            <div
              key={c.id}
              className={cn(
                "group flex items-start gap-1 rounded-lg px-2 py-2 transition-colors",
                activeId === c.id ? "bg-accent" : "hover:bg-muted/70",
              )}
            >
              <button
                type="button"
                onClick={() => onSelect(c.id)}
                className="min-w-0 flex-1 text-left"
              >
                <span className="block truncate text-[12.5px] font-medium text-foreground">{c.title}</span>
                <span className="block truncate text-[10.5px] text-muted-foreground">
                  {t("command.messageCount", { count: c.message_count ?? 0 })} ·{" "}
                  {formatDateTime(c.last_message_at || c.created_date, timezone)}
                </span>
              </button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-7 shrink-0 opacity-60 group-hover:opacity-100"
                    aria-label={t("command.actions")}
                  >
                    <MoreHorizontal className="size-3.5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem
                    onClick={() => {
                      setEditing(c);
                      setTitle(c.title);
                    }}
                  >
                    <Pencil className="mr-2 size-3.5" />
                    {t("command.renameAction")}
                  </DropdownMenuItem>
                  <DropdownMenuItem className="text-destructive" onClick={() => setRemoving(c)}>
                    <Trash2 className="mr-2 size-3.5" />
                    {t("command.deleteAction")}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          ))
        )}
      </div>

      <Dialog open={!!editing} onOpenChange={(v) => !v && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("command.rename")}</DialogTitle>
            <DialogDescription>{t("command.renameHint")}</DialogDescription>
          </DialogHeader>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} autoFocus />
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={busy}>
              {t("command.cancel")}
            </Button>
            <Button onClick={submitRename} disabled={busy || !title.trim()}>
              {t("command.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!removing} onOpenChange={(v) => !v && setRemoving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("command.deleteTitle")}</DialogTitle>
            <DialogDescription>{t("command.deleteBody")}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRemoving(null)} disabled={busy}>
              {t("command.keepIt")}
            </Button>
            <Button variant="destructive" onClick={submitDelete} disabled={busy}>
              {t("command.deleteAction")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
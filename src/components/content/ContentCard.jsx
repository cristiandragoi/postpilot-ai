import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { CalendarPlus, Copy, CopyPlus, Download, Loader2, Pencil, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import ContentSections from "@/components/content/ContentSections";
import ContentEditForm from "@/components/content/ContentEditForm";
import ScheduleDialog from "@/components/content/ScheduleDialog";
import StatusBadge from "@/components/app/StatusBadge";
import { downloadText, safeFilename, toPlainText } from "@/lib/content-text";
import { deleteContent, duplicateContent, regenerateSection, updateContent } from "@/lib/server-fns";
import { useTranslation } from "@/i18n/LanguageProvider";

export default function ContentCard({ item, workspaceId, onUpdated, onDeleted }) {
  const t = useTranslation();
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(null);
  const [error, setError] = useState("");
  const [scheduleOpen, setScheduleOpen] = useState(false);

  const patch = async (payload) => {
    setBusy(true);
    setError("");
    try {
      const updated = await updateContent({ data: { id: item.id, workspace_id: workspaceId, patch: payload } });
      onUpdated(updated);
      setEditing(false);
    } catch (err) {
      setError(err?.message ?? "Could not save");
    } finally {
      setBusy(false);
    }
  };

  const regenerate = async (section) => {
    setActive(section);
    setError("");
    try {
      const res = await regenerateSection({ data: { id: item.id, workspace_id: workspaceId, section } });
      onUpdated(res.item);
      toast.success("Section regenerated — one generation used");
    } catch (err) {
      setError(err?.message ?? "Could not regenerate");
    } finally {
      setActive(null);
    }
  };

  const copy = async () => {
    await navigator.clipboard.writeText(toPlainText(item));
    toast.success("Copied to clipboard");
  };

  const duplicate = async () => {
    setBusy(true);
    try {
      await duplicateContent({ data: { id: item.id, workspace_id: workspaceId } });
      toast.success("Duplicated as a new draft");
      onUpdated({ ...item, id: item.id, __refresh: Date.now() });
    } catch (err) {
      setError(err?.message ?? "Could not duplicate");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!window.confirm("Delete this content item? This cannot be undone.")) return;
    try {
      await deleteContent({ data: { id: item.id, workspace_id: workspaceId } });
      onDeleted(item.id);
    } catch (err) {
      setError(err?.message ?? "Could not delete");
    }
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-display text-sm font-semibold leading-snug">{item.title}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            v{item.version ?? 1} · {item.source === "ai" ? "AI generated" : "Written by you"}
            {item.scheduled_for ? " · scheduled" : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={item.status} />
          <Link
            to="/content/$contentId"
            params={{ contentId: item.id }}
            className="text-[11px] font-medium text-primary hover:underline"
          >
            {t("contentActions.open")}
          </Link>
        </div>
      </div>

      <div className="mt-4">
        {editing ? (
          <ContentEditForm
            item={item}
            busy={busy}
            error={error}
            onSave={patch}
            onCancel={() => setEditing(false)}
          />
        ) : (
          <ContentSections item={item} onRegenerate={regenerate} active={active} />
        )}
      </div>

      {error && !editing && (
        <p className="mt-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
          {error}
        </p>
      )}

      {!editing && (
        <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
          <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-[11px]" onClick={() => setEditing(true)}>
            <Pencil className="size-3" />
            {t("contentActions.edit")}
          </Button>
          <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-[11px]" onClick={copy}>
            <Copy className="size-3" />
            {t("contentActions.copy")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 text-[11px]"
            onClick={() => downloadText(safeFilename(item.title), toPlainText(item))}
          >
            <Download className="size-3" />
            {t("contentActions.export")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 text-[11px]"
            onClick={() => setScheduleOpen(true)}
          >
            <CalendarPlus className="size-3" />
            {item.scheduled_for ? t("contentActions.reschedule") : t("contentActions.schedule")}
          </Button>
          {(item.status === "generated" || item.status === "draft") && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1.5 text-[11px]"
              onClick={() => patch({ status: "review_required" })}
            >
              <Send className="size-3" />
              {t("contentActions.submitReview")}
            </Button>
          )}
          <Button variant="ghost" size="sm" className="h-7 gap-1.5 text-[11px]" onClick={duplicate}>
            <CopyPlus className="size-3" />
            {t("contentActions.duplicate")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto h-7 gap-1.5 text-[11px] text-destructive hover:text-destructive"
            onClick={remove}
          >
            <Trash2 className="size-3" />
            {t("contentActions.delete")}
          </Button>
          {busy && <Loader2 className="size-3.5 animate-spin text-muted-foreground" />}
        </div>
      )}

      {scheduleOpen && (
        <ScheduleDialog
          item={item}
          workspaceId={workspaceId}
          open={scheduleOpen}
          onOpenChange={setScheduleOpen}
          onScheduled={(updated) => {
            onUpdated(updated);
            toast.success("Added to the calendar");
          }}
        />
      )}
    </div>
  );
}
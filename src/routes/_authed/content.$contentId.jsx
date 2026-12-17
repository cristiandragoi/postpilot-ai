import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, CalendarPlus, Copy, CopyPlus, Download, Loader2, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import StatusBadge from "@/components/app/StatusBadge";
import ContentSections from "@/components/content/ContentSections";
import ContentEditForm from "@/components/content/ContentEditForm";
import ScheduleDialog from "@/components/content/ScheduleDialog";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { deleteContent, duplicateContent, getContent, regenerateSection, updateContent } from "@/lib/server-fns";
import { downloadText, formatDateTime, safeFilename, toPlainText } from "@/lib/content-text";
import { STATUS_TRANSITIONS, platformLabel, slugify } from "@/lib/content-meta";
import { useTranslation } from "@/i18n/LanguageProvider";

export const Route = createFileRoute("/_authed/content/$contentId")({
  head: () => ({ meta: [{ title: "Content — PostPilot" }] }),
  component: ContentEditorPage,
});

const statusKey = (status) =>
  `status.${String(status ?? "").replace(/_([a-z])/g, (_, c) => c.toUpperCase())}`;

function ContentEditorPage() {
  const { contentId } = Route.useParams();
  const { workspace, loading } = useWorkspace();
  const navigate = useNavigate();
  const t = useTranslation();
  const [state, setState] = useState({ item: null, brand: null, campaign: null });
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(null);
  const [error, setError] = useState("");
  const [scheduleOpen, setScheduleOpen] = useState(false);

  useEffect(() => {
    if (!workspace?.id) return;
    let alive = true;
    getContent({ data: { id: contentId, workspace_id: workspace.id } })
      .then((res) => alive && setState(res))
      .catch((e) => alive && setError(e?.message ?? "Could not load this content"));
    return () => {
      alive = false;
    };
  }, [workspace?.id, contentId]);

  const tz = workspace?.timezone ?? "Europe/Berlin";
  const item = state.item;

  const save = async (patch) => {
    setBusy(true);
    setError("");
    try {
      const updated = await updateContent({ data: { id: item.id, workspace_id: workspace.id, patch } });
      setState((s) => ({ ...s, item: updated }));
      setEditing(false);
      toast.success("Saved");
    } catch (e) {
      setError(e?.message ?? "Could not save");
    } finally {
      setBusy(false);
    }
  };

  const regenerate = async (section) => {
    setActive(section);
    setError("");
    try {
      const res = await regenerateSection({ data: { id: item.id, workspace_id: workspace.id, section } });
      setState((s) => ({ ...s, item: res.item }));
      toast.success("Section regenerated — one generation used");
    } catch (e) {
      setError(e?.message ?? "Could not regenerate");
    } finally {
      setActive(null);
    }
  };

  const remove = async () => {
    if (!window.confirm(t("content.deleteConfirm"))) return;
    try {
      await deleteContent({ data: { id: item.id, workspace_id: workspace.id } });
      toast.success("Deleted");
      navigate({ to: "/drafts" });
    } catch (e) {
      setError(e?.message ?? "Could not delete");
    }
  };

  const duplicate = async () => {
    setBusy(true);
    try {
      const copy = await duplicateContent({ data: { id: item.id, workspace_id: workspace.id } });
      toast.success("Duplicated");
      navigate({ to: "/content/$contentId", params: { contentId: copy.id } });
    } catch (e) {
      setError(e?.message ?? "Could not duplicate");
    } finally {
      setBusy(false);
    }
  };

  if (loading || (!item && !error)) {
    return (
      <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
        <Skeleton className="h-96 rounded-2xl" />
        <Skeleton className="h-64 rounded-2xl" />
      </div>
    );
  }

  if (!item) {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <p className="text-sm text-muted-foreground">{error || t("content.notFound")}</p>
        <Button asChild variant="outline" size="sm" className="mt-4">
          <Link to="/drafts">{t("content.backToDrafts")}</Link>
        </Button>
      </div>
    );
  }

  const transitions = (STATUS_TRANSITIONS[item.status] ?? []).filter(
    (s) => s !== "published" && s !== "publishing",
  );

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="sm" className="h-8 gap-1 text-xs">
          <Link to="/drafts">
            <ArrowLeft className="size-3.5" />
            {t("common.back")}
          </Link>
        </Button>
        <StatusBadge status={item.status} />
        <span className="text-[11px] text-muted-foreground">v{item.version ?? 1}</span>
        <div className="ml-auto flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 text-[11px]"
            onClick={async () => {
              await navigator.clipboard.writeText(toPlainText(item));
              toast.success("Copied to clipboard");
            }}
          >
            <Copy className="size-3" />
            {t("content.copy")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 text-[11px]"
            onClick={() => downloadText(safeFilename(item.title), toPlainText(item))}
          >
            <Download className="size-3" />
            {t("content.export")}
          </Button>
          <Button variant="ghost" size="sm" className="h-8 gap-1.5 text-[11px]" onClick={duplicate}>
            <CopyPlus className="size-3" />
            {t("content.duplicate")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 gap-1.5 text-[11px] text-destructive hover:text-destructive"
            onClick={remove}
          >
            <Trash2 className="size-3" />
            {t("common.delete")}
          </Button>
        </div>
      </div>

      {error && (
        <p className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
          {error}
        </p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[1fr_300px]">
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0 pb-3">
            <div className="min-w-0">
              <CardTitle className="truncate text-base">{item.title}</CardTitle>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {platformLabel(item.platform)} · {t(`contentMeta.format.${item.format}`)}
                {item.tone ? ` · ${t("contentMeta.tone." + slugify(item.tone))}` : ""}
              </p>
            </div>
            {!editing && (
              <Button variant="outline" size="sm" className="h-8 shrink-0 gap-1.5 text-[11px]" onClick={() => setEditing(true)}>
                <Pencil className="size-3" />
                {t("common.edit")}
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {editing ? (
              <ContentEditForm
                item={item}
                busy={busy}
                error={error}
                onSave={save}
                onCancel={() => setEditing(false)}
              />
            ) : (
              <ContentSections item={item} onRegenerate={regenerate} active={active} />
            )}
          </CardContent>
        </Card>

        <div className="space-y-3">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-[13px]">{t("content.statusTitle")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="text-[11px] leading-relaxed text-muted-foreground">
                {t("content.statusIntro", { status: t(statusKey(item.status)) })}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {transitions.map((next) => (
                  <Button
                    key={next}
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    disabled={busy}
                    onClick={() => save({ status: next })}
                  >
                    {busy && <Loader2 className="mr-1 size-3 animate-spin" />}
                    {t(statusKey(next))}
                  </Button>
                ))}
                {transitions.length === 0 && (
                  <p className="text-[11px] text-muted-foreground">{t("content.noTransitions")}</p>
                )}
              </div>
              <p className="text-[10.5px] leading-relaxed text-muted-foreground">{t("content.publishedNote")}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-[13px]">{t("content.scheduling")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="text-[11px] text-muted-foreground">
                {item.scheduled_for ? formatDateTime(item.scheduled_for, tz) : t("content.notScheduled")}
              </p>
              <Button
                variant="outline"
                size="sm"
                className="h-8 w-full gap-1.5 text-[11px]"
                onClick={() => setScheduleOpen(true)}
              >
                <CalendarPlus className="size-3" />
                {item.scheduled_for ? t("content.reschedule") : t("content.addToCalendar")}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-[13px]">{t("content.details")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1.5 text-[11.5px]">
              <Row label={t("content.brand")} value={state.brand?.name ?? "—"} />
              <Row label={t("content.campaign")} value={state.campaign?.name ?? "—"} />
              <Row label={t("content.objective")} value={item.objective || "—"} />
              <Row label={t("content.category")} value={item.category || "—"} />
              <Row label={t("content.language")} value={item.language || "—"} />
              <Row label={t("content.tone")} value={item.tone || "—"} />
              <Row label={t("content.length")} value={item.length || "—"} />
              <Row label={t("content.source")} value={item.source === "ai" ? t("content.sourceAi") : t("content.sourceManual")} />
              <Row label={t("content.created")} value={formatDateTime(item.created_date, tz)} />
              <Row label={t("content.updated")} value={formatDateTime(item.updated_date, tz)} />
            </CardContent>
          </Card>
        </div>
      </div>

      {scheduleOpen && (
        <ScheduleDialog
          item={item}
          workspaceId={workspace.id}
          open={scheduleOpen}
          onOpenChange={setScheduleOpen}
          onScheduled={(updated) => {
            setState((s) => ({ ...s, item: updated }));
            toast.success("Added to the calendar");
          }}
        />
      )}
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="max-w-[60%] text-right font-medium leading-snug">{value}</span>
    </div>
  );
}
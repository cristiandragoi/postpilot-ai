import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import MediaAttachmentEditor from "@/components/media/MediaAttachmentEditor";
import { useTranslation } from "@/i18n/LanguageProvider";

const Field = ({ label, children, hint }) => (
  <div>
    <Label className="text-[12px]">{label}</Label>
    {children}
    {hint && <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>}
  </div>
);

export default function ContentEditForm({ item, onSave, onCancel, busy, error }) {
  const t = useTranslation();
  const [f, setF] = useState({
    title: item.title ?? "",
    hook: item.hook ?? "",
    body: item.body ?? "",
    caption: item.caption ?? "",
    hashtags: (item.hashtags ?? []).join(", "),
    call_to_action: item.call_to_action ?? "",
    visual_notes: item.visual_notes ?? "",
    video_scenes: (item.video_scenes ?? []).join("\n"),
    suggested_format: item.suggested_format ?? "",
  });

  const [mediaIds, setMediaIds] = useState(item.media_ids ?? []);

  const set = (key) => (e) => setF((prev) => ({ ...prev, [key]: e.target.value }));

  const save = () =>
    onSave({
      title: f.title,
      hook: f.hook,
      body: f.body,
      caption: f.caption,
      hashtags: f.hashtags.split(",").map((s) => s.trim()).filter(Boolean),
      media_ids: mediaIds,
      call_to_action: f.call_to_action,
      visual_notes: f.visual_notes,
      video_scenes: f.video_scenes.split("\n").map((s) => s.trim()).filter(Boolean),
      suggested_format: f.suggested_format,
    });

  return (
    <div className="space-y-3">
      <Field label={t("content.title")}>
        <Input value={f.title} onChange={set("title")} maxLength={200} />
      </Field>
      <Field label={t("content.hook")}>
        <Textarea value={f.hook} onChange={set("hook")} rows={2} />
      </Field>
      <Field label={t("content.body")}>
        <Textarea value={f.body} onChange={set("body")} rows={6} />
      </Field>
      <Field label={t("content.caption")}>
        <Textarea value={f.caption} onChange={set("caption")} rows={3} />
      </Field>
      <Field label={t("content.hashtags")} hint={t("content.hashtagsHint")}>
        <Input value={f.hashtags} onChange={set("hashtags")} />
      </Field>
      <Field label={t("content.cta")}>
        <Input value={f.call_to_action} onChange={set("call_to_action")} />
      </Field>
      <Field label={t("content.visual")}>
        <Textarea value={f.visual_notes} onChange={set("visual_notes")} rows={2} />
      </Field>
      <Field label={t("content.scenes")} hint={t("content.scenesHint")}>
        <Textarea value={f.video_scenes} onChange={set("video_scenes")} rows={3} />
      </Field>
      <Field label={t("content.suggestedFormat")}>
        <Input value={f.suggested_format} onChange={set("suggested_format")} />
      </Field>

      <div className="rounded-lg border p-3">
        <MediaAttachmentEditor
          value={mediaIds}
          onChange={setMediaIds}
          platform={item.platform}
          format={item.format}
          caption={f.caption}
          hashtags={f.hashtags.split(",").map((s) => s.trim()).filter(Boolean)}
          scheduledFor={item.scheduled_for}
        />
      </div>

      {error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
          {t("common.cancel")}
        </Button>
        <Button type="button" size="sm" onClick={save} disabled={busy}>
          {busy && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
          {t("content.saveChanges")}
        </Button>
      </div>
    </div>
  );
}
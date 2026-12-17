import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ImagePlus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { getMediaAssets, updateMediaAsset } from "@/lib/media-fns";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { useSignedMedia } from "@/hooks/useSignedMedia";
import { useTranslation } from "@/i18n/LanguageProvider";
import PlatformPreview from "@/components/preview/PlatformPreview";
import MediaThumb from "@/components/media/MediaThumb";
import MediaPicker from "@/components/media/MediaPicker";

/**
 * Attachments for one post: order, alt text, removal, and the platform preview.
 *
 * Only asset ids are stored on the content record, so a post references one library
 * file instead of copying it, and reordering is just a reorder of ids.
 */
export default function MediaAttachmentEditor({ value = [], onChange, platform, format, caption, hashtags, scheduledFor }) {
  const t = useTranslation();
  const { workspace } = useWorkspace();
  const workspaceId = workspace?.id;
  const [assets, setAssets] = useState([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [error, setError] = useState("");
  const key = value.join(",");
  const urls = useSignedMedia(workspaceId, value);

  useEffect(() => {
    if (!workspaceId || !value.length) {
      setAssets([]);
      return;
    }
    let alive = true;
    getMediaAssets({ data: { workspace_id: workspaceId, ids: value.slice(0, 20) } })
      .then((result) => alive && setAssets(result.assets))
      .catch(() => alive && setAssets([]));
    return () => {
      alive = false;
    };
  }, [workspaceId, key]);

  const move = (index, direction) => {
    const next = [...value];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };

  const remove = (id) => onChange(value.filter((v) => v !== id));

  const setAlt = async (asset, altText) => {
    setError("");
    setAssets((prev) => prev.map((a) => (a.id === asset.id ? { ...a, alt_text: altText } : a)));
    try {
      await updateMediaAsset({ data: { workspace_id: workspaceId, id: asset.id, patch: { alt_text: altText } } });
    } catch (e) {
      setError(e?.message ?? t("media.altSaveError"));
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <Label className="text-[12px]">{t("media.mediaLabel")}</Label>
        <Button size="sm" variant="outline" onClick={() => setPickerOpen(true)} type="button">
          <ImagePlus className="mr-1.5 size-3.5" />
          {value.length ? t("media.changeMedia") : t("media.addMedia")}
        </Button>
      </div>

      {assets.length === 0 ? (
        <p className="rounded-lg border border-dashed px-3 py-4 text-center text-[11px] text-muted-foreground">
          {t("media.noMediaAttached")}
        </p>
      ) : (
        <div className="space-y-2">
          {assets.map((asset, index) => (
            <div key={asset.id} className="flex gap-2 rounded-lg border p-2">
              <div className="size-14 shrink-0 overflow-hidden rounded-md bg-muted">
                <MediaThumb asset={asset} url={urls[asset.id]} rounded="rounded-md" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1">
                  <span className="min-w-0 flex-1 truncate text-[12px] font-medium">{asset.display_name}</span>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-6"
                    onClick={() => move(index, -1)}
                    disabled={index === 0}
                    aria-label={t("media.moveEarlier", { name: asset.display_name })}
                  >
                    <ArrowUp className="size-3" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-6"
                    onClick={() => move(index, 1)}
                    disabled={index === assets.length - 1}
                    aria-label={t("media.moveLater", { name: asset.display_name })}
                  >
                    <ArrowDown className="size-3" />
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-6 text-destructive"
                    onClick={() => remove(asset.id)}
                    aria-label={t("media.removeAsset", { name: asset.display_name })}
                  >
                    <Trash2 className="size-3" />
                  </Button>
                </div>
                <input
                  className="w-full rounded-md border border-input bg-transparent px-2 py-1 text-[11px]"
                  value={asset.alt_text ?? ""}
                  placeholder={t("media.altText")}
                  maxLength={400}
                  aria-label={t("media.altFor", { name: asset.display_name })}
                  onChange={(e) => setAlt(asset, e.target.value)}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {error && <p className="text-[11px] text-destructive">{error}</p>}

      <PlatformPreview
        platform={platform}
        format={format}
        caption={caption}
        hashtags={hashtags}
        media={assets}
        urls={urls}
        scheduledFor={scheduledFor}
      />

      <MediaPicker
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        workspaceId={workspaceId}
        initial={value}
        onPick={onChange}
      />
    </div>
  );
}
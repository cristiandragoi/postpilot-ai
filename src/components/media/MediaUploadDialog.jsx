import { useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { registerMediaAsset } from "@/lib/media-fns";
import { ACCEPTED_TYPES, ACCEPT_ATTRIBUTE, MEDIA_LIMITS, formatBytes } from "@/lib/media-meta";
import { useTranslation } from "@/i18n/LanguageProvider";

/** Reads dimensions in the browser; the server validates the bytes, not these numbers. */
function readMeta(file, kind) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    if (kind === "video") {
      const video = document.createElement("video");
      video.preload = "metadata";
      video.onloadedmetadata = () => {
        resolve({ width: video.videoWidth, height: video.videoHeight, duration: video.duration || 0 });
        URL.revokeObjectURL(url);
      };
      video.onerror = () => {
        resolve({});
        URL.revokeObjectURL(url);
      };
      video.src = url;
      return;
    }
    const image = new Image();
    image.onload = () => {
      resolve({ width: image.naturalWidth, height: image.naturalHeight });
      URL.revokeObjectURL(url);
    };
    image.onerror = () => {
      resolve({});
      URL.revokeObjectURL(url);
    };
    image.src = url;
  });
}

const STAGE_PROGRESS = { queued: 5, uploading: 45, validating: 80, done: 100, error: 100 };

/** Drag-and-drop, multi-file upload with per-file status. */
export default function MediaUploadDialog({ open, onOpenChange, workspaceId, brands, folders, onUploaded }) {
  const t = useTranslation();
  const [brandId, setBrandId] = useState("");
  const [folderId, setFolderId] = useState("");
  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef(null);

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList ?? []);
    if (!files.length || !workspaceId) return;
    setBusy(true);
    const created = [];

    for (const file of files) {
      const key = `${file.name}:${file.size}:${Math.random().toString(36).slice(2, 7)}`;
      setItems((prev) => [...prev, { key, name: file.name, size: file.size, status: "queued", message: "" }]);
      const update = (patch) => setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...patch } : i)));

      try {
        const accepted = ACCEPTED_TYPES.find((t2) => t2.mime === file.type);
        if (!accepted) {
          update({ status: "error", message: t("media.unsupported") });
          continue;
        }
        const limit = accepted.kind === "video" ? MEDIA_LIMITS.video.maxBytes : MEDIA_LIMITS.image.maxBytes;
        if (file.size > limit) {
          update({
            status: "error",
            message: t("media.tooLarge", {
              kind: t(accepted.kind === "video" ? "media.videos" : "media.images").toLowerCase(),
              limit: accepted.kind === "video" ? MEDIA_LIMITS.video.label : MEDIA_LIMITS.image.label,
            }),
          });
          continue;
        }

        const meta = await readMeta(file, accepted.kind);
        update({ status: "uploading" });
        const { file_uri } = await base44.integrations.Core.UploadPrivateFile({ file });

        update({ status: "validating" });
        const result = await registerMediaAsset({
          data: {
            workspace_id: workspaceId,
            storage_uri: file_uri,
            original_filename: file.name,
            mime_type: file.type,
            size_bytes: file.size,
            brand_id: brandId && brandId !== "shared" ? brandId : undefined,
            folder_id: folderId && folderId !== "none" ? folderId : undefined,
            width: Math.round(meta.width || 0),
            height: Math.round(meta.height || 0),
            duration_seconds: Number(meta.duration || 0),
          },
        });

        if (result.duplicate) {
          update({ status: "done", message: t("media.duplicate") });
        } else {
          update({ status: "done", message: t("media.added") });
          created.push(result.asset);
        }
      } catch (error) {
        update({ status: "error", message: error?.message ?? t("media.uploadFailed") });
      }
    }

    setBusy(false);
    if (created.length) {
      onUploaded(created);
      toast.success(t("media.filesAdded", { count: created.length }));
    }
  };

  const pending = items.filter((i) => i.status === "error").length;

  return (
    <Dialog open={open} onOpenChange={(next) => (!busy || !next ? onOpenChange(next) : null)}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("media.uploadMedia")}</DialogTitle>
          <DialogDescription>
            {t("media.uploadDesc", { imageLimit: MEDIA_LIMITS.image.label, videoLimit: MEDIA_LIMITS.video.label })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFiles(e.dataTransfer.files);
            }}
            className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors ${
              dragging ? "border-primary bg-accent/50" : "border-border bg-muted/30"
            }`}
          >
            <Upload className="size-5 text-muted-foreground" />
            <p className="text-[13px] font-medium">{t("media.dropFiles")}</p>
            <p className="text-[11px] text-muted-foreground">{t("media.dropHint")}</p>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept={ACCEPT_ATTRIBUTE}
              className="hidden"
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = "";
              }}
            />
            <Button size="sm" variant="outline" onClick={() => inputRef.current?.click()} disabled={busy}>
              {t("media.chooseFiles")}
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label className="text-[12px]">{t("media.brandOptional")}</Label>
              <Select value={brandId} onValueChange={setBrandId}>
                <SelectTrigger className="h-8 text-[12px]" aria-label={t("media.brandOptional")}>
                  <SelectValue placeholder={t("media.shared")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="shared">{t("media.shared")}</SelectItem>
                  {brands.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[12px]">{t("media.folderOptional")}</Label>
              <Select value={folderId} onValueChange={setFolderId}>
                <SelectTrigger className="h-8 text-[12px]" aria-label={t("media.folderOptional")}>
                  <SelectValue placeholder={t("media.unfiled")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("media.unfiled")}</SelectItem>
                  {folders.map((f) => (
                    <SelectItem key={f.id} value={f.id}>
                      {f.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {items.length > 0 && (
            <div className="space-y-2">
              {items.map((item) => (
                <div key={item.key} className="rounded-lg border px-3 py-2">
                  <div className="flex items-center gap-2">
                    {item.status === "done" && <CheckCircle2 className="size-3.5 text-emerald-500" />}
                    {item.status === "error" && <AlertCircle className="size-3.5 text-destructive" />}
                    {(item.status === "uploading" || item.status === "validating" || item.status === "queued") && (
                      <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
                    )}
                    <span className="min-w-0 flex-1 truncate text-[12px]">{item.name}</span>
                    <span className="text-[11px] text-muted-foreground">{formatBytes(item.size)}</span>
                  </div>
                  <Progress value={STAGE_PROGRESS[item.status] ?? 0} className="mt-1.5 h-1" />
                  {item.message && (
                    <p className={`mt-1 text-[11px] ${item.status === "error" ? "text-destructive" : "text-muted-foreground"}`}>
                      {item.message}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}

          {pending > 0 && <p className="text-[11px] text-muted-foreground">{t("media.refused", { count: pending })}</p>}

          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
              {t("common.close")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
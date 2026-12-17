import { useEffect, useState } from "react";
import { Archive, Download, Loader2, RotateCcw, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { deleteMediaAsset, getMediaUsage, updateMediaAsset } from "@/lib/media-fns";
import { formatBytes } from "@/lib/media-meta";
import { signedUrlFor } from "@/hooks/useSignedMedia";
import { useTranslation } from "@/i18n/LanguageProvider";
import MediaThumb from "./MediaThumb";

const STATUS_TONE = {
  scheduled: "text-purple-600 dark:text-purple-400",
  publishing: "text-blue-600 dark:text-blue-400",
  published: "text-emerald-600 dark:text-emerald-400",
};

/** Detail panel: metadata, taxonomy, usage and lifecycle actions for one asset. */
export default function MediaDetailPanel({ asset, url, workspaceId, brands, folders, onClose, onChanged, onDeleted }) {
  const t = useTranslation();
  const [form, setForm] = useState({ display_name: "", description: "", alt_text: "", tags: "", brand_id: "", folder_id: "" });
  const [usage, setUsage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!asset) return;
    setForm({
      display_name: asset.display_name ?? "",
      description: asset.description ?? "",
      alt_text: asset.alt_text ?? "",
      tags: (asset.tags ?? []).join(", "),
      brand_id: asset.brand_id || "shared",
      folder_id: asset.folder_id || "none",
    });
    setUsage(null);
    setError("");
    getMediaUsage({ data: { workspace_id: workspaceId, id: asset.id } })
      .then((r) => setUsage(r.items))
      .catch(() => setUsage([]));
  }, [asset?.id, workspaceId]);

  if (!asset) return null;

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const updated = await updateMediaAsset({
        data: {
          workspace_id: workspaceId,
          id: asset.id,
          patch: {
            display_name: form.display_name.trim(),
            description: form.description,
            alt_text: form.alt_text,
            tags: form.tags.split(",").map((x) => x.trim()).filter(Boolean),
            brand_id: form.brand_id === "shared" ? "" : form.brand_id,
            folder_id: form.folder_id === "none" ? "" : form.folder_id,
          },
        },
      });
      onChanged(updated);
      toast.success(t("media.assetUpdated"));
    } catch (e) {
      setError(e?.message ?? t("common.error"));
    } finally {
      setBusy(false);
    }
  };

  const toggleArchive = async () => {
    setBusy(true);
    setError("");
    try {
      const updated = await updateMediaAsset({
        data: { workspace_id: workspaceId, id: asset.id, patch: { archived: !asset.archived } },
      });
      onChanged(updated);
      toast.success(updated.archived ? t("media.assetArchived") : t("media.assetRestored"));
    } catch (e) {
      setError(e?.message ?? t("common.error"));
    } finally {
      setBusy(false);
    }
  };

  const toggleFavorite = async () => {
    try {
      const updated = await updateMediaAsset({
        data: { workspace_id: workspaceId, id: asset.id, patch: { favorite: !asset.favorite } },
      });
      onChanged(updated);
    } catch (e) {
      setError(e?.message ?? t("common.error"));
    }
  };

  const remove = async () => {
    setBusy(true);
    setError("");
    try {
      await deleteMediaAsset({ data: { workspace_id: workspaceId, id: asset.id } });
      toast.success(t("media.assetDeleted"));
      onDeleted(asset.id);
    } catch (e) {
      setError(e?.message ?? t("common.error"));
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    try {
      const link = await signedUrlFor(workspaceId, asset.id);
      if (!link) throw new Error(t("media.downloadFailed"));
      window.open(link, "_blank", "noopener,noreferrer");
    } catch (e) {
      setError(e?.message ?? t("media.downloadFailed"));
    }
  };

  return (
    <Dialog open onOpenChange={(open) => (!open ? onClose() : null)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="truncate pr-6">{asset.display_name}</DialogTitle>
          <DialogDescription>
            {asset.mime_type} · {formatBytes(asset.size_bytes)}
            {asset.width && asset.height ? ` · ${asset.width}×${asset.height}` : ""}
            {asset.duration_seconds ? ` · ${Math.round(asset.duration_seconds)}s` : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="aspect-video overflow-hidden rounded-lg border bg-muted">
            <MediaThumb asset={asset} url={url} rounded="rounded-lg" />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label className="text-[12px]">{t("media.displayName")}</Label>
              <Input
                value={form.display_name}
                maxLength={160}
                onChange={(e) => setForm({ ...form, display_name: e.target.value })}
              />
            </div>
            <div>
              <Label className="text-[12px]">{t("content.brand")}</Label>
              <Select value={form.brand_id} onValueChange={(v) => setForm({ ...form, brand_id: v })}>
                <SelectTrigger className="h-9 text-[12px]" aria-label={t("content.brand")}>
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
              <Label className="text-[12px]">{t("media.folder")}</Label>
              <Select value={form.folder_id} onValueChange={(v) => setForm({ ...form, folder_id: v })}>
                <SelectTrigger className="h-9 text-[12px]" aria-label={t("media.folderName")}>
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
            <div className="sm:col-span-2">
              <Label className="text-[12px]">{t("common.description")}</Label>
              <Textarea
                rows={2}
                maxLength={600}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            <div className="sm:col-span-2">
              <Label className="text-[12px]">{t("media.altText")}</Label>
              <Textarea
                rows={2}
                maxLength={400}
                value={form.alt_text}
                onChange={(e) => setForm({ ...form, alt_text: e.target.value })}
                placeholder={t("media.altPlaceholder")}
              />
            </div>
            <div className="sm:col-span-2">
              <Label className="text-[12px]">{t("media.tags")}</Label>
              <Input
                value={form.tags}
                onChange={(e) => setForm({ ...form, tags: e.target.value })}
                placeholder={t("media.tagsPlaceholder")}
              />
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-[12px] font-medium">{t("media.usedIn")}</p>
            {usage === null ? (
              <p className="text-[11px] text-muted-foreground">{t("media.checking")}</p>
            ) : usage.length === 0 ? (
              <p className="text-[11px] text-muted-foreground">{t("media.notAttached")}</p>
            ) : (
              <ul className="space-y-1">
                {usage.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-2 rounded-md border px-2 py-1 text-[11px]">
                    <span className="truncate">{u.title}</span>
                    <span className={STATUS_TONE[u.status] ?? "text-muted-foreground"}>
                      {t(`status.${String(u.status ?? "").replace(/_([a-z])/g, (_, c) => c.toUpperCase())}`)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {usage?.some((u) => u.blocking) && (
              <p className="mt-1 text-[11px] text-amber-600 dark:text-amber-400">{t("media.blockingNote")}</p>
            )}
          </div>

          {error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t pt-3">
            <Button size="sm" onClick={save} disabled={busy || !form.display_name.trim()}>
              {busy && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
              {t("common.save")}
            </Button>
            <Button size="sm" variant="outline" onClick={download}>
              <Download className="mr-1.5 size-3.5" />
              {t("common.download")}
            </Button>
            <Button size="sm" variant="outline" onClick={toggleFavorite}>
              <Star className={`mr-1.5 size-3.5 ${asset.favorite ? "fill-amber-400 text-amber-500" : ""}`} />
              {asset.favorite ? t("media.unfavorite") : t("media.favorite")}
            </Button>
            <Button size="sm" variant="outline" onClick={toggleArchive} disabled={busy}>
              {asset.archived ? <RotateCcw className="mr-1.5 size-3.5" /> : <Archive className="mr-1.5 size-3.5" />}
              {asset.archived ? t("media.restore") : t("media.archive")}
            </Button>
            <Button size="sm" variant="outline" onClick={remove} disabled={busy} className="text-destructive">
              <Trash2 className="mr-1.5 size-3.5" />
              {t("common.delete")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
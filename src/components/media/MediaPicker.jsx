import { useEffect, useMemo, useState } from "react";
import { Check, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { listMedia } from "@/lib/media-fns";
import { useSignedMedia } from "@/hooks/useSignedMedia";
import { useTranslation } from "@/i18n/LanguageProvider";
import MediaThumb from "./MediaThumb";

/** Browse-and-pick dialog used while composing a post. Preserves pick order. */
export default function MediaPicker({ open, onOpenChange, workspaceId, multiple = true, initial = [], onPick }) {
  const t = useTranslation();
  const [assets, setAssets] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState(initial);

  useEffect(() => {
    if (!open || !workspaceId) return;
    setPicked(initial);
    setSearch("");
    setLoading(true);
    listMedia({ data: { workspace_id: workspaceId, limit: 48 } })
      .then((result) => setAssets(result.assets))
      .catch(() => setAssets([]))
      .finally(() => setLoading(false));
  }, [open, workspaceId]);

  const urls = useSignedMedia(workspaceId, assets.map((a) => a.id));
  const visible = useMemo(
    () =>
      assets.filter((a) =>
        search ? a.display_name.toLowerCase().includes(search.toLowerCase()) : true,
      ),
    [assets, search],
  );

  const toggle = (id) => {
    setPicked((prev) => {
      if (prev.includes(id)) return prev.filter((p) => p !== id);
      return multiple ? [...prev, id] : [id];
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("media.chooseMedia")}</DialogTitle>
          <DialogDescription>
            {multiple ? t("media.chooseMany") : t("media.chooseOne")} {t("media.chooseNote")}
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("media.searchLibrary")}
            className="pl-8"
            aria-label={t("media.searchLibrary")}
          />
        </div>

        {loading ? (
          <p className="py-8 text-center text-[12px] text-muted-foreground">{t("media.libraryLoading")}</p>
        ) : visible.length === 0 ? (
          <p className="py-8 text-center text-[12px] text-muted-foreground">{t("media.libraryEmpty")}</p>
        ) : (
          <div className="grid max-h-[46vh] grid-cols-3 gap-2 overflow-y-auto pr-1 sm:grid-cols-4">
            {visible.map((asset) => {
              const index = picked.indexOf(asset.id);
              return (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => toggle(asset.id)}
                  aria-pressed={index >= 0}
                  aria-label={
                    index >= 0
                      ? t("media.removeAsset", { name: asset.display_name })
                      : t("media.openAsset", { name: asset.display_name })
                  }
                  className={`relative overflow-hidden rounded-lg border transition-all ${
                    index >= 0 ? "ring-2 ring-primary" : "hover:border-primary/40"
                  }`}
                >
                  <div className="aspect-square bg-muted">
                    <MediaThumb asset={asset} url={urls[asset.id]} rounded="rounded-none" />
                  </div>
                  {index >= 0 && (
                    <span className="absolute right-1 top-1 flex size-5 items-center justify-center rounded-full bg-primary text-[10px] font-semibold text-primary-foreground">
                      {multiple ? index + 1 : <Check className="size-3" />}
                    </span>
                  )}
                  <span className="block truncate px-1.5 py-1 text-left text-[10px] text-muted-foreground">
                    {asset.display_name}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="flex items-center justify-between gap-2 border-t pt-3">
          <span className="text-[11px] text-muted-foreground">{t("media.selected", { count: picked.length })}</span>
          <div className="flex gap-2">
            <Button size="sm" variant="ghost" onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              size="sm"
              onClick={() => {
                onPick(picked);
                onOpenChange(false);
              }}
            >
              {t("media.attach", { count: picked.length })}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
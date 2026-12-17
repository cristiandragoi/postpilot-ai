import { Film, Star } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { formatBytes } from "@/lib/media-meta";
import { useTranslation } from "@/i18n/LanguageProvider";
import MediaThumb from "./MediaThumb";

/** One asset tile in the grid. */
export default function MediaCard({ asset, url, selected, onToggle, onOpen, onFavorite }) {
  const t = useTranslation();
  return (
    <div
      className={cn(
        "group relative overflow-hidden rounded-xl border bg-card transition-shadow hover:shadow-md",
        selected && "ring-2 ring-primary ring-offset-2 ring-offset-background",
      )}
    >
      <button
        type="button"
        onClick={() => onOpen(asset)}
        className="block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        aria-label={t("media.openAsset", { name: asset.display_name })}
      >
        <div className="relative aspect-[4/3] overflow-hidden bg-muted">
          <MediaThumb asset={asset} url={url} rounded="rounded-none" />
          {asset.file_type === "video" && (
            <span className="absolute bottom-2 left-2 inline-flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
              <Film className="size-3" />
              {asset.duration_seconds ? `${Math.round(asset.duration_seconds)}s` : t("media.video")}
            </span>
          )}
          {asset.usage_count > 0 && (
            <span className="absolute bottom-2 right-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
              {t("media.usedInCount", { count: asset.usage_count })}
            </span>
          )}
        </div>
        <div className="space-y-1 p-3">
          <p className="truncate text-[13px] font-medium" title={asset.display_name}>
            {asset.display_name}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {formatBytes(asset.size_bytes)}
            {asset.width && asset.height ? ` · ${asset.width}×${asset.height}` : ""}
          </p>
          {asset.tags?.length > 0 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {asset.tags.slice(0, 2).map((tag) => (
                <Badge key={tag} variant="secondary" className="px-1.5 py-0 text-[10px] font-normal">
                  {tag}
                </Badge>
              ))}
              {asset.tags.length > 2 && (
                <span className="text-[10px] text-muted-foreground">+{asset.tags.length - 2}</span>
              )}
            </div>
          )}
        </div>
      </button>

      <div className="absolute left-2 top-2 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 data-[selected=true]:opacity-100" data-selected={selected}>
        <span className="flex size-6 items-center justify-center rounded-md bg-background/90 shadow-sm">
          <Checkbox
            checked={selected}
            onCheckedChange={() => onToggle(asset.id)}
            aria-label={t("media.selectAsset", { name: asset.display_name })}
          />
        </span>
      </div>

      <button
        type="button"
        onClick={() => onFavorite(asset)}
        aria-label={
          asset.favorite
            ? t("media.removeFav", { name: asset.display_name })
            : t("media.addFav", { name: asset.display_name })
        }
        aria-pressed={asset.favorite}
        className="absolute right-2 top-2 rounded-md bg-background/90 p-1 shadow-sm transition-opacity hover:bg-background"
      >
        <Star className={cn("size-3.5", asset.favorite ? "fill-amber-400 text-amber-500" : "text-muted-foreground")} />
      </button>
    </div>
  );
}
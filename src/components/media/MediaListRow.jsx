import { Star } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { formatBytes } from "@/lib/media-meta";
import { useTranslation } from "@/i18n/LanguageProvider";
import MediaThumb from "./MediaThumb";

const formatDate = (value, locale) =>
  value ? new Date(value).toLocaleDateString(locale, { day: "2-digit", month: "short", year: "numeric" }) : "—";

/** One asset row in the list view. */
export default function MediaListRow({ asset, url, selected, onToggle, onOpen, onFavorite }) {
  const t = useTranslation();
  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-lg border bg-card px-3 py-2 transition-colors hover:bg-accent/40",
        selected && "border-primary/50 bg-accent/60",
      )}
    >
      <Checkbox
        checked={selected}
        onCheckedChange={() => onToggle(asset.id)}
        aria-label={t("media.selectAsset", { name: asset.display_name })}
      />
      <button
        type="button"
        onClick={() => onOpen(asset)}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        <div className="size-10 shrink-0 overflow-hidden rounded-md bg-muted">
          <MediaThumb asset={asset} url={url} rounded="rounded-md" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-medium">{asset.display_name}</p>
          <p className="truncate text-[11px] text-muted-foreground">
            {asset.mime_type} · {formatBytes(asset.size_bytes)} · {formatDate(asset.created_date, "en-GB")}
            {asset.usage_count > 0 ? ` · ${t("media.usedInCount", { count: asset.usage_count })}` : ""}
          </p>
        </div>
      </button>
      <button
        type="button"
        onClick={() => onFavorite(asset)}
        aria-label={asset.favorite ? t("media.unfavorite") : t("media.favorite")}
        aria-pressed={asset.favorite}
        className="rounded-md p-1 hover:bg-background"
      >
        <Star className={cn("size-3.5", asset.favorite ? "fill-amber-400 text-amber-500" : "text-muted-foreground")} />
      </button>
    </div>
  );
}
import { AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n/LanguageProvider";

/** A clearly-labelled Facebook Page post preview. Not a pixel copy of Facebook. */
export default function FacebookPreview({ caption, hashtags = [], media = [], urls = {}, brandName }) {
  const t = useTranslation();
  const pageName = brandName || t("preview.samplePage");
  const text = [caption, hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ")]
    .filter(Boolean)
    .join("\n\n");
  const shown = media.slice(0, 10);

  return (
    <div className="rounded-xl border bg-card p-3">
      <div className="mb-2 flex items-center gap-2">
        <div className="flex size-8 items-center justify-center rounded-full bg-primary/10 text-[11px] font-semibold text-primary">
          {pageName.slice(0, 2).toUpperCase()}
        </div>
        <div className="min-w-0">
          <p className="truncate text-[12px] font-semibold">{pageName}</p>
          <p className="text-[10px] text-muted-foreground">{t("preview.fbSponsored")}</p>
        </div>
      </div>

      <p className="whitespace-pre-wrap break-words text-[12px] leading-relaxed">
        {text || <span className="text-muted-foreground">{t("preview.fbEmpty")}</span>}
      </p>

      {shown.length > 0 && (
        <div
          className={cn(
            "mt-2 grid gap-0.5 overflow-hidden rounded-lg bg-muted",
            shown.length === 1 ? "grid-cols-1" : shown.length === 2 ? "grid-cols-2" : "grid-cols-2",
          )}
        >
          {shown.map((asset, index) => {
            const url = urls[asset.id];
            return (
              <div
                key={asset.id}
                className={cn(
                  "overflow-hidden bg-muted",
                  shown.length === 3 && index === 0 ? "col-span-2" : "",
                )}
              >
                {asset.file_type === "video" ? (
                  <video src={url} muted playsInline preload="metadata" className="h-full w-full object-cover" />
                ) : url ? (
                  <img src={url} alt={asset.alt_text || asset.display_name} className="h-full w-full object-cover" />
                ) : (
                  <div className="aspect-square" />
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-2 flex items-center justify-between border-t pt-1.5 text-[10px] text-muted-foreground">
        <span>{t("preview.fbCharacters", { count: text.length })}</span>
        <span>{t("preview.fbActions")}</span>
      </div>
    </div>
  );
}
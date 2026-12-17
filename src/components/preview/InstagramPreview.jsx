import { useState } from "react";
import { ChevronLeft, ChevronRight, Film, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n/LanguageProvider";

const CAPTION_MAX = 2200;

/** Instagram preview for image posts, carousels and Reels. Labelled as a preview. */
export default function InstagramPreview({ caption, hashtags = [], media = [], urls = {}, handle }) {
  const t = useTranslation();
  const accountHandle = handle || t("preview.sampleHandle");
  const [index, setIndex] = useState(0);
  const tags = hashtags.map((h) => (h.startsWith("#") ? h : `#${h}`)).join(" ");
  const text = [caption, tags].filter(Boolean).join("\n\n");
  const video = media.find((a) => a.file_type === "video");
  const images = media.filter((a) => a.file_type !== "video");
  const carousel = !video && images.length > 1;
  const current = video ? video : images[Math.min(index, Math.max(0, images.length - 1))];
  const url = current ? urls[current.id] : "";

  return (
    <div className="mx-auto w-full max-w-[340px] overflow-hidden rounded-xl border bg-card">
      <div className="flex items-center gap-2 px-3 py-2">
        <div className="size-7 rounded-full bg-gradient-to-br from-fuchsia-500 via-rose-500 to-amber-400" />
        <p className="text-[12px] font-semibold">{accountHandle}</p>
        <span className="ml-auto text-[10px] text-muted-foreground">
          {video ? t("preview.igReel") : carousel ? t("preview.igCarousel") : t("preview.igPost")}
        </span>
      </div>

      <div className="relative aspect-[4/5] bg-black">
        {current ? (
          video ? (
            <>
              <video src={url} muted playsInline preload="metadata" className="h-full w-full object-cover" />
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="flex size-10 items-center justify-center rounded-full bg-black/50">
                  <Play className="size-4 text-white" />
                </span>
              </span>
              {current.duration_seconds > 0 && (
                <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-[10px] text-white">
                  <Film className="size-2.5" />
                  {Math.round(current.duration_seconds)}s
                </span>
              )}
            </>
          ) : url ? (
            <img src={url} alt={current.alt_text || current.display_name} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full items-center justify-center text-[11px] text-white/60">{t("preview.igLoading")}</div>
          )
        ) : (
          <div className="flex h-full items-center justify-center px-6 text-center text-[11px] text-white/60">
            {t("preview.igNeeds")}
          </div>
        )}

        {carousel && (
          <>
            <button
              type="button"
              aria-label={t("preview.igPrevious")}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
              className="absolute left-1 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-1 text-white disabled:opacity-30"
              disabled={index === 0}
            >
              <ChevronLeft className="size-3.5" />
            </button>
            <button
              type="button"
              aria-label={t("preview.igNext")}
              onClick={() => setIndex((i) => Math.min(images.length - 1, i + 1))}
              className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-1 text-white disabled:opacity-30"
              disabled={index === images.length - 1}
            >
              <ChevronRight className="size-3.5" />
            </button>
            <div className="absolute inset-x-0 top-2 flex justify-center gap-1">
              {images.map((asset, i) => (
                <span
                  key={asset.id}
                  className={cn("size-1.5 rounded-full", i === index ? "bg-white" : "bg-white/40")}
                />
              ))}
            </div>
          </>
        )}
      </div>

      <div className="space-y-1 px-3 py-2">
        <p className="whitespace-pre-wrap break-words text-[11px] leading-relaxed">
          {text || <span className="text-muted-foreground">{t("preview.igEmpty")}</span>}
        </p>
        <div className="flex items-center justify-between border-t pt-1.5 text-[10px] text-muted-foreground">
          <span>
            {t("preview.igCharacters", { count: text.length, max: CAPTION_MAX })}
          </span>
          {carousel && <span>{t("preview.igImages", { count: images.length })}</span>}
        </div>
      </div>
    </div>
  );
}
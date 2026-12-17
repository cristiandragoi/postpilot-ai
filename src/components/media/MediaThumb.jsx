import { FileQuestion, Film, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Renders one asset from a signed URL. Images load in place; videos show their first
 * frame only when the browser can decode it, otherwise a labelled placeholder — no
 * poster frames are generated server-side, and pretending otherwise would be a lie.
 */
export default function MediaThumb({ asset, url, className, rounded = "rounded-lg" }) {
  const isVideo = asset?.file_type === "video";

  if (!url) {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-muted/60 text-muted-foreground",
          rounded,
          className,
        )}
      >
        {asset?.file_type === "other" ? (
          <FileQuestion className="size-5" />
        ) : isVideo ? (
          <Film className="size-5" />
        ) : (
          <Loader2 className="size-4 animate-spin" />
        )}
      </div>
    );
  }

  if (isVideo) {
    return (
      <video
        src={url}
        muted
        playsInline
        preload="metadata"
        className={cn("h-full w-full bg-black object-cover", rounded, className)}
        aria-label={asset?.alt_text || asset?.display_name || "Video asset"}
      />
    );
  }

  return (
    <img
      src={url}
      alt={asset?.alt_text || asset?.display_name || "Media asset"}
      loading="lazy"
      className={cn("h-full w-full object-cover", rounded, className)}
    />
  );
}
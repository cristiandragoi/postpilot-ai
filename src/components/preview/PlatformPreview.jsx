import { AlertCircle, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { mediaCompatibility, postShapeKey } from "@/lib/media-meta";
import FacebookPreview from "./FacebookPreview";
import InstagramPreview from "./InstagramPreview";
import { useI18n } from "@/i18n/LanguageProvider";

/**
 * Preview dispatcher. Previews are approximations of the provider's post layout, not
 * reproductions of its interface, and are labelled as previews everywhere they appear.
 */
export default function PlatformPreview({
  platform,
  format,
  caption,
  hashtags = [],
  media = [],
  urls = {},
  brandName,
  handle,
  scheduledFor,
}) {
  const { t, format: fmt } = useI18n();
  const pageName = brandName || t("preview.samplePage");
  const accountHandle = handle || t("preview.sampleHandle");
  const provider = platform === "instagram" ? "instagram" : platform === "facebook" ? "facebook" : null;
  const compat = provider
    ? mediaCompatibility({ provider, format, assets: media })
    : { ok: true, errorIssues: [], warningIssues: [] };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary" className="text-[10px] uppercase tracking-wide">
          {t("preview.badge")}
        </Badge>
        <span className="text-[11px] text-muted-foreground">
          {provider ? t(postShapeKey({ provider, format, assets: media })) : t("preview.noPreview")}
        </span>
      </div>

      {provider === "facebook" && (
        <FacebookPreview caption={caption} hashtags={hashtags} media={media} urls={urls} brandName={pageName} />
      )}
      {provider === "instagram" && (
        <InstagramPreview caption={caption} hashtags={hashtags} media={media} urls={urls} handle={accountHandle} />
      )}
      {!provider && (
        <p className="rounded-lg border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
          {t("preview.otherPlatforms")}
        </p>
      )}

      {compat.errorIssues.map((issue, index) => (
        <p key={`${issue.code}-${index}`} className="flex items-start gap-1.5 text-[11px] text-destructive">
          <AlertCircle className="mt-0.5 size-3 shrink-0" />
          {t(`mediaCompat.${issue.code}`, issue.params)}
        </p>
      ))}
      {compat.warningIssues.map((issue, index) => (
        <p key={`${issue.code}-${index}`} className="flex items-start gap-1.5 text-[11px] text-amber-600 dark:text-amber-400">
          <Info className="mt-0.5 size-3 shrink-0" />
          {t(`mediaCompat.${issue.code}`, issue.params)}
        </p>
      ))}

      {scheduledFor && (
        <p className="text-[11px] text-muted-foreground">
          {t("preview.scheduledFor", {
            date: fmt.dateTime(scheduledFor, { dateStyle: "medium", timeStyle: "short" }),
          })}
        </p>
      )}
    </div>
  );
}
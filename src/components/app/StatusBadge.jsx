import { Badge } from "@/components/ui/badge";
import { STATUS_TONE_CLASS, statusMeta } from "@/lib/content-meta";
import { useTranslation } from "@/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

const camel = (value) => String(value ?? "").replace(/_([a-z])/g, (_, c) => c.toUpperCase());

/**
 * Status chips are machine values. The value itself is never translated; only its
 * label is, through the shared status vocabulary, with the English meta label as the
 * fallback for any status that has no key yet.
 */
export default function StatusBadge({ status, className = "" }) {
  const t = useTranslation();
  const meta = statusMeta(status);
  const key = `status.${camel(status)}`;
  const translated = t(key);
  return (
    <Badge
      variant="outline"
      className={cn("rounded-full border px-2 py-0.5 text-[10px] font-medium", STATUS_TONE_CLASS[meta.tone], className)}
    >
      {translated === key ? meta.label : translated}
    </Badge>
  );
}
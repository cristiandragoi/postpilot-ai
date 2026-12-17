import { Bookmark, BookmarkCheck, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n/LanguageProvider";
import FindingSourceNotes from "@/components/research/FindingSourceNotes";
import FindingActions from "@/components/research/FindingActions";
import { FINDING_KIND_KEYS, FINDING_EVIDENCE } from "@/components/research/finding-presentation";

// Only plain HTTP(S) addresses can become source links.
const isHttpUrl = (value) => typeof value === "string" && /^https?:\/\//i.test(value.trim());

export default function FindingCard({ finding, busy, onToggleSaved, onCreateIdea, onCreateContent, ideaId }) {
  const { t, format } = useI18n();
  const evidence = FINDING_EVIDENCE[finding.evidence] ?? FINDING_EVIDENCE.hypothesis;
  const kindKey = FINDING_KIND_KEYS[finding.kind];
  const linkable = isHttpUrl(finding.source_url) && finding.source_status !== "invalid";
  const blockedLink = !!finding.source_url && !linkable;
  return (
    <div className="rounded-xl border border-border bg-card p-3.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant="outline" className="rounded-full border-border bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
          {kindKey ? t(kindKey) : finding.kind}
        </Badge>
        <Badge variant="outline" className={cn("rounded-full border px-2 py-0.5 text-[10px] font-medium", evidence.tone)}>
          {t(evidence.labelKey)}
        </Badge>
        <span className="text-[10.5px] text-muted-foreground">{t("research.finding.relevance", { score: format.number(finding.relevance ?? 3) })}</span>
        <Button variant="ghost" size="icon" className="ml-auto size-7" onClick={() => onToggleSaved(finding)} disabled={busy}
          aria-label={t(finding.saved ? "research.finding.removeBookmark" : "research.finding.bookmark")}>
          {finding.saved ? <BookmarkCheck className="size-3.5 text-primary" /> : <Bookmark className="size-3.5" />}
        </Button>
      </div>
      <p className="mt-2 font-display text-[13px] font-semibold leading-snug">{finding.title}</p>
      <p className="mt-1 text-[12.5px] leading-relaxed text-muted-foreground">{finding.detail}</p>
      {linkable ? (
        <a href={finding.source_url} target="_blank" rel="noreferrer noopener" className="mt-2 inline-flex max-w-full items-center gap-1 text-[11.5px] font-medium text-primary hover:underline">
          <Link2 className="size-3 shrink-0" />
          <span className="truncate">{finding.source_title || finding.source_url}</span>
        </a>
      ) : null}
      <FindingSourceNotes finding={finding} evidence={evidence} blockedLink={blockedLink} />
      <FindingActions finding={finding} busy={busy} ideaId={ideaId} onCreateIdea={onCreateIdea} onCreateContent={onCreateContent} />
    </div>
  );
}
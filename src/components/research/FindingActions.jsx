import { Link } from "@tanstack/react-router";
import { FileText, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTranslation } from "@/i18n/LanguageProvider";

export default function FindingActions({ finding, busy, ideaId, onCreateIdea, onCreateContent }) {
  const t = useTranslation();
  return (
    <div className="mt-2.5 flex flex-wrap gap-1.5">
      {ideaId ? (
        <Button asChild size="sm" variant="outline" className="h-7 gap-1 px-2 text-[11px]">
          <Link to="/ideas">
            <Lightbulb className="size-3" />
            {t("research.finding.openIdea")}
          </Link>
        </Button>
      ) : (
        <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-[11px]" onClick={() => onCreateIdea(finding)} disabled={busy}>
          <Lightbulb className="size-3" />
          {t("research.finding.saveAsIdea")}
        </Button>
      )}
      <Button size="sm" variant="outline" className="h-7 gap-1 px-2 text-[11px]" onClick={() => onCreateContent(finding)} disabled={busy}>
        <FileText className="size-3" />
        {t("research.finding.createDraft")}
      </Button>
    </div>
  );
}
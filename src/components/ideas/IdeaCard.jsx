import { Link } from "@tanstack/react-router";
import { Copy, Loader2, MoreHorizontal, Pencil, Star, Trash2, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { platformLabel } from "@/lib/content-meta";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n/LanguageProvider";

export const IDEA_STATUS = {
  new: { labelKey: "ideas.status.new", tone: "border-[hsl(214_80%_88%)] bg-[hsl(214_90%_96%)] text-[hsl(214_80%_38%)] dark:border-[hsl(214_50%_30%)] dark:bg-[hsl(214_60%_18%)] dark:text-[hsl(214_90%_80%)]" },
  saved: { labelKey: "ideas.status.saved", tone: "border-[hsl(150_45%_82%)] bg-[hsl(150_55%_94%)] text-[hsl(155_65%_26%)] dark:border-[hsl(155_35%_28%)] dark:bg-[hsl(155_40%_16%)] dark:text-[hsl(150_60%_76%)]" },
  in_development: { labelKey: "ideas.status.inDevelopment", tone: "border-[hsl(43_85%_82%)] bg-[hsl(43_95%_94%)] text-[hsl(35_85%_32%)] dark:border-[hsl(35_45%_30%)] dark:bg-[hsl(35_50%_18%)] dark:text-[hsl(43_95%_78%)]" },
  converted: { labelKey: "ideas.status.converted", tone: "border-primary/25 bg-accent text-accent-foreground" },
  archived: { labelKey: "ideas.status.archived", tone: "border-border bg-muted text-muted-foreground" },
};

const EFFORT_KEY = { low: "ideas.effort.low", medium: "ideas.effort.medium", high: "ideas.effort.high" };

/** Localised label for an idea status id. */
export const ideaStatusLabel = (t, id) => (IDEA_STATUS[id] ? t(IDEA_STATUS[id].labelKey) : id);

export default function IdeaCard({ idea, busy, onFavourite, onEdit, onDuplicate, onDelete, onConvert, onStatus }) {
  const t = useTranslation();
  const status = IDEA_STATUS[idea.status] ?? IDEA_STATUS.new;
  const converted = idea.status === "converted" && idea.converted_content_id;

  return (
    <div className="flex h-full flex-col rounded-xl border border-border bg-card p-3.5">
      <div className="flex items-center gap-1.5">
        <Badge variant="outline" className={cn("rounded-full border px-2 py-0.5 text-[10px] font-medium", status.tone)}>
          {t(status.labelKey)}
        </Badge>
        {idea.platform && (
          <span className="text-[10.5px] font-medium text-muted-foreground">{platformLabel(idea.platform)}</span>
        )}
        <span className="text-[10.5px] text-muted-foreground">
          · {t(EFFORT_KEY[idea.effort] ?? "ideas.effort.medium")}
        </span>
        <div className="ml-auto flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            onClick={() => onFavourite(idea)}
            disabled={busy}
            aria-label={idea.favourite ? t("ideas.card.favouriteRemove") : t("ideas.card.favouriteAdd")}
          >
            <Star className={cn("size-3.5", idea.favourite ? "fill-primary text-primary" : "text-muted-foreground")} />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-7" aria-label={t("ideas.actions")}>
                <MoreHorizontal className="size-3.5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onEdit(idea)}>
                <Pencil className="mr-2 size-3.5" />
                {t("ideas.card.edit")}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => onDuplicate(idea)}>
                <Copy className="mr-2 size-3.5" />
                {t("ideas.card.duplicate")}
              </DropdownMenuItem>
              {idea.status !== "archived" ? (
                <DropdownMenuItem onClick={() => onStatus(idea, "archived")}>
                  <Trash2 className="mr-2 size-3.5" />
                  {t("ideas.card.archive")}
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onClick={() => onStatus(idea, "saved")}>{t("ideas.restore")}</DropdownMenuItem>
              )}
              <DropdownMenuItem className="text-destructive" onClick={() => onDelete(idea)}>
                <Trash2 className="mr-2 size-3.5" />
                {t("ideas.card.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <p className="mt-2 font-display text-[13.5px] font-semibold leading-snug">{idea.title}</p>
      {idea.description && (
        <p className="mt-1 line-clamp-3 text-[12px] leading-relaxed text-muted-foreground">{idea.description}</p>
      )}
      {idea.hook && (
        <p className="mt-2 rounded-lg border border-border/70 bg-muted/50 px-2.5 py-1.5 text-[11.5px] italic leading-snug">
          “{idea.hook}”
        </p>
      )}

      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10.5px] text-muted-foreground">
        <span>{t("ideas.card.relevance", { score: idea.relevance ?? 3 })}</span>
        {idea.brand_name && <span>· {idea.brand_name}</span>}
        {idea.source === "research" && <span>· {t("ideas.card.fromResearch")}</span>}
        {idea.seasonal_note && <span>· {idea.seasonal_note}</span>}
      </div>

      <div className="mt-auto flex items-center gap-1.5 pt-3">
        {converted ? (
          <Button asChild size="sm" variant="outline" className="h-7 px-2 text-[11px]">
            <Link to="/content/$contentId" params={{ contentId: idea.converted_content_id }}>
              {t("ideas.card.openDraft")}
            </Link>
          </Button>
        ) : (
          <Button size="sm" className="h-7 gap-1 px-2 text-[11px]" onClick={() => onConvert(idea)} disabled={busy}>
            {busy ? <Loader2 className="size-3 animate-spin" /> : <Wand2 className="size-3" />}
            {t("ideas.card.convert")}
          </Button>
        )}
        {idea.status !== "in_development" && !converted && (
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-[11px]"
            onClick={() => onStatus(idea, "in_development")}
            disabled={busy}
          >
            {t("ideas.card.startDeveloping")}
          </Button>
        )}
      </div>
    </div>
  );
}
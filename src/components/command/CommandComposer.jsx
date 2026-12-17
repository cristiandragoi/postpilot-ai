import { Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/i18n/LanguageProvider";

/** Starter instructions. Keys only: the rendered text follows the interface language. */
export const SUGGESTION_KEYS = [
  "command.suggest.campaign7",
  "command.suggest.tenIdeas",
  "command.suggest.nextWeek",
  "command.suggest.analyse",
  "command.suggest.gaps",
  "command.suggest.tiktok",
];

export default function CommandComposer({ value, onChange, onSend, busy, disabled, error }) {
  const t = useTranslation();
  const submit = (event) => {
    event?.preventDefault();
    if (!busy && value.trim().length > 1) onSend();
  };

  return (
    <form onSubmit={submit} className="border-t border-border bg-background/95 p-3">
      {error && (
        <p className="mb-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
          {error}
        </p>
      )}
      <div className="flex items-end gap-2">
        <Textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) submit(e);
          }}
          aria-label={t("command.messageAria")}
          placeholder={t("command.placeholder")}
          rows={2}
          maxLength={2000}
          disabled={disabled}
          className="min-h-[54px] resize-none text-[13px]"
        />
        <Button
          type="submit"
          size="icon"
          className="size-10 shrink-0"
          aria-label={t("command.send")}
          disabled={busy || disabled || value.trim().length < 2}
        >
          {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
        </Button>
      </div>
      <p className="mt-1.5 text-[10.5px] text-muted-foreground">{t("command.composer.helper")}</p>
    </form>
  );
}
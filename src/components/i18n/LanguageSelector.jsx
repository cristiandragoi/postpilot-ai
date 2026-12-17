import { Check, Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useI18n } from "@/i18n/LanguageProvider";
import { cn } from "@/lib/utils";

/**
 * Language selector: globe icon plus the current language in its own name.
 * Switching is immediate — no reload, no logout, no server round trip needed
 * for the interface to change.
 */
export default function LanguageSelector({ compact = false, align = "end", className }) {
  const { language, setLanguage, languages, t } = useI18n();
  const active = languages.find((l) => l.code === language);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size={compact ? "icon" : "sm"}
          className={cn("gap-1.5", className)}
          aria-label={t("language.selector")}
          title={`${t("language.selector")}: ${active?.native ?? ""}`}
        >
          <Globe className="size-4" />
          {!compact && <span className="max-w-[7rem] truncate text-xs font-medium">{active?.native}</span>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} className="w-52">
        <DropdownMenuLabel className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {t("language.current")}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {languages.map((option) => (
          <DropdownMenuItem
            key={option.code}
            onSelect={() => setLanguage(option.code)}
            className="flex items-center justify-between gap-2"
          >
            <span className={cn("text-sm", option.code === language ? "font-semibold" : "font-normal")}>
              {option.native}
            </span>
            {option.code === language && <Check className="size-3.5 text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
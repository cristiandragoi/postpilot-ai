import { Bot, Sparkles } from "lucide-react";
import PlanCard from "@/components/command/PlanCard";
import { formatDateTime } from "@/lib/content-text";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n/LanguageProvider";

export default function MessageList({ messages, timezone, busyRunId, onExecute, onCancel, onRecover }) {
  const t = useTranslation();
  if (!messages.length) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center">
        <span className="grid size-11 place-items-center rounded-xl bg-accent text-accent-foreground">
          <Sparkles className="size-5" />
        </span>
        <p className="mt-4 font-display text-sm font-semibold">{t("command.emptyTitle")}</p>
        <p className="mt-1.5 max-w-md text-[12.5px] leading-relaxed text-muted-foreground">{t("command.emptyBody")}</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {messages.map((message) => {
        const isUser = message.role === "user";
        return (
          <div key={message.id} className={cn("flex gap-2.5", isUser ? "justify-end" : "justify-start")}>
            {!isUser && (
              <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-primary/10 text-primary">
                <Bot className="size-3.5" />
              </span>
            )}
            <div className={cn("min-w-0 max-w-[85%]", isUser && "order-1")}>
              <div
                className={cn(
                  "whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed",
                  isUser
                    ? "bg-primary text-primary-foreground"
                    : message.kind === "error"
                      ? "border border-destructive/30 bg-destructive/5 text-foreground"
                      : "border border-border bg-card text-foreground",
                )}
              >
                {message.content}
              </div>
              {!isUser && message.run && (
                <PlanCard
                  run={message.run}
                  busy={busyRunId === message.run.id}
                  onExecute={() => onExecute(message.run.id)}
                  onCancel={() => onCancel(message.run.id)}
                  onRecover={() => onRecover(message.run.id)}
                />
              )}
              <p className={cn("mt-1 text-[10.5px] text-muted-foreground", isUser && "text-right")}>
                {formatDateTime(message.created_date, timezone)}
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
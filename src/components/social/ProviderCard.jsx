import { Lock, Plug, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useTranslation } from "@/i18n/LanguageProvider";
import StatusPill from "./StatusPill";

/**
 * One entry in the platform catalogue. A provider that cannot be connected states
 * plainly why — it never shows a button that pretends to work. The state comes from
 * the server's readiness matrix, not from a constant in this file.
 */
const STATE_KEY = {
  ready: { tone: "green", key: "readyToConnect" },
  configuration_required: { tone: "yellow", key: "configurationRequired" },
  unverified: { tone: "blue", key: "readyToAuthorize" },
};

export default function ProviderCard({ provider, connectedCount, onSimulate, onExplain, onConnect, readiness }) {
  const t = useTranslation();
  const isSimulation = provider.mode === "simulation";
  const state = STATE_KEY[readiness?.state] ?? { tone: "gray", key: "comingSoon" };
  const canConnect = !isSimulation && readiness?.state && readiness.state !== "configuration_required";

  return (
    <Card className="h-full">
      <CardContent className="flex h-full flex-col p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-display text-sm font-semibold">{provider.label}</p>
            <p className="mt-0.5 text-[11.5px] text-muted-foreground">
              {isSimulation
                ? t("social.internalTestDouble")
                : `${provider.accountTypes.join(", ")} ${t("social.account")}`}
            </p>
          </div>
          {isSimulation ? (
            <StatusPill tone="blue">{t("social.available")}</StatusPill>
          ) : (
            <StatusPill tone={state.tone}>{t(`social.${state.key}`)}</StatusPill>
          )}
        </div>

        <p className="mt-2 line-clamp-3 text-[12px] leading-relaxed text-muted-foreground">
          {isSimulation ? t("social.simProviderDesc") : t("social.providerBlocked")}
        </p>

        <div className="mt-3 flex flex-wrap gap-1">
          {(provider.roadmap?.length ? provider.roadmap : provider.implemented ?? []).slice(0, 4).map((id) => (
            <span key={id} className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] capitalize text-muted-foreground">
              {id.replace(/_/g, " ")}
            </span>
          ))}
          {!isSimulation && (
            <span className="rounded-md bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
              {t("social.morePlanned")}
            </span>
          )}
        </div>

        {!isSimulation && readiness?.missing?.length > 0 && (
          <p className="mt-2 text-[10.5px] leading-relaxed text-muted-foreground">
            {t("social.needs", { items: readiness.missing.join(", ") })}
          </p>
        )}

        <div className="mt-auto flex items-center gap-2 border-t border-border pt-3">
          {isSimulation ? (
            <>
              <Button size="sm" className="h-7 text-[11px]" onClick={onSimulate}>
                <Sparkles className="mr-1 size-3" />
                {t("social.connectSimulation")}
              </Button>
              {connectedCount > 0 && (
                <span className="text-[11px] text-muted-foreground">
                  {t("social.connectedCount", { count: connectedCount })}
                </span>
              )}
            </>
          ) : (
            <>
              {canConnect ? (
                <Button size="sm" className="h-7 text-[11px]" onClick={() => onConnect?.(provider)}>
                  <Plug className="mr-1 size-3" />
                  {t("social.connect")}
                </Button>
              ) : (
                <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => onExplain(provider)}>
                  <Lock className="mr-1 size-3" />
                  {t("social.configurationRequired")}
                </Button>
              )}
              {readiness?.connected_accounts > 0 && (
                <span className="ml-auto text-[10.5px] text-muted-foreground">
                  {t("social.connectedCount", { count: readiness.connected_accounts })}
                </span>
              )}
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
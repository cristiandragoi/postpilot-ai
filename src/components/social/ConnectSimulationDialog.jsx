import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SIMULATED_PLATFORMS } from "@/lib/social/providers";
import { CONNECTION_SCENARIOS } from "@/lib/social/lifecycle";
import { useTranslation } from "@/i18n/LanguageProvider";

export default function ConnectSimulationDialog({ open, onOpenChange, onSubmit, busy, error }) {
  const t = useTranslation();
  const [platform, setPlatform] = useState("instagram");
  const [name, setName] = useState("");
  const [scenario, setScenario] = useState("connected");

  useEffect(() => {
    if (!open) return;
    setPlatform("instagram");
    setName("");
    setScenario("connected");
  }, [open]);

  const platformLabel = SIMULATED_PLATFORMS.find((p) => p.id === platform)?.label ?? t("social.simulation");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("social.simTitle")}</DialogTitle>
          <DialogDescription>{t("social.simDesc")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div>
            <Label className="text-[12px]">{t("social.simPlatform")}</Label>
            <Select value={platform} onValueChange={setPlatform}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SIMULATED_PLATFORMS.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-[12px]">{t("social.simName")}</Label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={80}
              placeholder={t("social.simNamePlaceholder", { platform: platformLabel })}
            />
          </div>

          <div>
            <Label className="text-[12px]">{t("social.simState")}</Label>
            <Select value={scenario} onValueChange={setScenario}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CONNECTION_SCENARIOS.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {t(`publishing.connScenario.${s.id}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {t(`publishing.connScenarioDesc.${scenario}`)}
            </p>
          </div>

          {error && (
            <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-2.5 py-1.5 text-[11.5px] text-destructive">
              {error}
            </p>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button
            type="button"
            disabled={busy}
            onClick={() => onSubmit({ simulated_platform: platform, display_name: name.trim(), scenario })}
          >
            {busy && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
            {t("social.connectSimulation")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
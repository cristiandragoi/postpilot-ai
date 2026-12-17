import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check, Download, Globe, Languages, Loader2, Sparkles, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ActivityPanel, AddAppsPanel, ApiKeysPanel, GoogleAuthPanel } from "@/components/settings/SettingsExtras";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import PageHeader from "@/components/app/PageHeader";
import AccountDeletionCard from "@/components/settings/AccountDeletionCard";
import { useAuth } from "@/lib/AuthContext";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { exportWorkspaceData, getUsage, updateWorkspace } from "@/lib/server-fns";
import { downloadText } from "@/lib/content-text";
import { LANGUAGES } from "@/lib/content-meta";
import { planOf } from "@/lib/plans";
import { useI18n } from "@/i18n/LanguageProvider";

export const Route = createFileRoute("/_authed/settings")({
  head: () => ({ meta: [{ title: "Settings — PostPilot" }] }),
  component: SettingsPage,
});

const TIMEZONES = [
  "Europe/Berlin",
  "Europe/London",
  "Europe/Paris",
  "Europe/Madrid",
  "Europe/Rome",
  "Europe/Warsaw",
  "Europe/Bucharest",
  "Europe/Lisbon",
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

/** One row of the personal language card: icon, label, hint, selector. */
function LanguageRow({ icon: Icon, label, hint, value, onChange, options, testId }) {
  return (
    <div className="flex flex-col gap-2 border-b border-border pb-4 last:border-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
      <div className="flex min-w-0 gap-2.5">
        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0">
          <p className="text-[13px] font-medium">{label}</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">{hint}</p>
        </div>
      </div>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full shrink-0 sm:w-44" aria-label={label} data-testid={testId}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function SettingsPage() {
  const { workspace, setWorkspace, loading } = useWorkspace();
  const { user, refresh } = useAuth();
  const { t, languages, language, setLanguage, aiLanguage, setAiLanguage, contentLanguage, setContentLanguage, missing } =
    useI18n();
  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState("Europe/Berlin");
  const [workspaceLanguage, setWorkspaceLanguage] = useState("en");
  const [fullName, setFullName] = useState("");
  const [usage, setUsage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [accountBusy, setAccountBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!workspace) return;
    setName(workspace.name ?? "");
    setTimezone(workspace.timezone ?? "Europe/Berlin");
    setWorkspaceLanguage(workspace.default_language ?? "en");
  }, [workspace?.id]);

  useEffect(() => {
    setFullName(user?.full_name ?? "");
  }, [user?.id]);

  useEffect(() => {
    if (!workspace?.id) return;
    getUsage({ data: { workspace_id: workspace.id } }).then(setUsage).catch(() => {});
  }, [workspace?.id]);

  const saveWorkspace = async () => {
    setBusy(true);
    setError("");
    try {
      const updated = await updateWorkspace({
        data: { workspace_id: workspace.id, name: name.trim(), timezone, default_language: workspaceLanguage },
      });
      setWorkspace(updated);
      toast.success(t("settings.workspaceUpdated"));
    } catch (e) {
      setError(e?.message ?? t("common.error"));
    } finally {
      setBusy(false);
    }
  };

  const saveAccount = async () => {
    setAccountBusy(true);
    try {
      await base44.auth.updateMe({ full_name: fullName.trim() });
      await refresh();
      toast.success(t("settings.accountUpdated"));
    } catch (e) {
      setError(e?.message ?? t("common.error"));
    } finally {
      setAccountBusy(false);
    }
  };

  const exportData = async () => {
    try {
      const data = await exportWorkspaceData({ data: { workspace_id: workspace.id } });
      downloadText(`postpilot-export-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 2));
      toast.success(t("settings.exported"));
    } catch (e) {
      setError(e?.message ?? t("common.error"));
    }
  };

  if (loading || !workspace) return null;

  const plan = planOf(workspace.plan);
  const languageOptions = languages.map((l) => ({ value: l.code, label: l.native }));
  const contentOptions = LANGUAGES.map((l) => ({ value: l.id, label: l.label }));

  return (
    <div className="max-w-3xl">
      <PageHeader title={t("settings.title")} description={t("settings.subtitle")} />

      {error && (
        <p className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
          {error}
        </p>
      )}

      <Tabs defaultValue="workspace" className="space-y-4">
      <TabsList className="flex h-auto flex-wrap justify-start">
        <TabsTrigger value="workspace">Workspace</TabsTrigger>
        <TabsTrigger value="keys">API Keys</TabsTrigger>
        <TabsTrigger value="google">Google Auth</TabsTrigger>
        <TabsTrigger value="activity">Activity Feed</TabsTrigger>
        <TabsTrigger value="apps">Add Apps</TabsTrigger>
      </TabsList>
      <TabsContent value="keys"><ApiKeysPanel workspaceId={workspace.id} /></TabsContent>
      <TabsContent value="google"><GoogleAuthPanel workspaceId={workspace.id} /></TabsContent>
      <TabsContent value="activity"><ActivityPanel workspaceId={workspace.id} timezone={workspace.timezone} /></TabsContent>
      <TabsContent value="apps"><AddAppsPanel workspaceId={workspace.id} /></TabsContent>
      <TabsContent value="workspace" className="space-y-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-sm">
              <Languages className="size-4 text-primary" />
              {t("settings.languageCard")}
            </CardTitle>
            <CardDescription>{t("settings.languageHint")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <LanguageRow
              icon={Globe}
              label={t("language.interface")}
              hint={t("language.interfaceHint")}
              value={language}
              onChange={setLanguage}
              options={languageOptions}
              testId="language-interface"
            />
            <LanguageRow
              icon={Sparkles}
              label={t("language.ai")}
              hint={t("language.aiHint")}
              value={aiLanguage}
              onChange={setAiLanguage}
              options={languageOptions}
              testId="language-ai"
            />
            <LanguageRow
              icon={Wand2}
              label={t("language.content")}
              hint={t("language.contentHint")}
              value={contentLanguage}
              onChange={setContentLanguage}
              options={contentOptions}
              testId="language-content"
            />
            <p className="text-[11px] text-muted-foreground">{t("language.fallbackNote")}</p>
            {missing.length > 0 && (
              <p className="rounded-md border border-border bg-muted/40 px-2.5 py-1.5 font-mono text-[10px] text-muted-foreground">
                {t("i18nHealth.missingKeys", { count: missing.length })}{" "}
                {missing
                  .slice(0, 3)
                  .map((m) => `${m.language}:${m.key}`)
                  .join(", ")}
                {missing.length > 3 ? "…" : ""}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t("settings.workspace")}</CardTitle>
            <CardDescription>{t("settings.workspaceHint")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <Label className="text-[12px]">{t("settings.workspaceName")}</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label className="text-[12px]">{t("common.timezone")}</Label>
                <Select value={timezone} onValueChange={setTimezone}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIMEZONES.map((tz) => (
                      <SelectItem key={tz} value={tz}>
                        {tz}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-[12px]">{t("settings.defaultContentLanguage")}</Label>
                <Select value={workspaceLanguage} onValueChange={setWorkspaceLanguage}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {contentOptions.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <Button size="sm" onClick={saveWorkspace} disabled={busy || !name.trim()}>
              {busy ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Check className="mr-1.5 size-3.5" />}
              {t("settings.saveWorkspace")}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t("settings.planUsage")}</CardTitle>
            <CardDescription>
              {t("app.planSuffix", { plan: t(plan.nameKey) })} · {t("settings.generations")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <div className="flex items-baseline justify-between text-[12px]">
                <span className="font-medium">{t("settings.generations")}</span>
                <span className="text-muted-foreground">
                  {usage ? `${usage.used} / ${usage.limit}` : "—"}
                </span>
              </div>
              <Progress
                value={usage ? Math.min(100, (usage.used / Math.max(1, usage.limit)) * 100) : 0}
                className="mt-2 h-1.5"
              />
              <p className="mt-2 text-[11px] text-muted-foreground">
                {plan.brands === 1
                  ? t("settings.planBrands", { count: plan.brands })
                  : t("settings.planBrandsOther", { count: plan.brands })}
              </p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t("settings.yourAccount")}</CardTitle>
            <CardDescription>{t("settings.accountHint")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label className="text-[12px]">{t("common.fullName")}</Label>
                <Input value={fullName} onChange={(e) => setFullName(e.target.value)} maxLength={80} />
              </div>
              <div>
                <Label className="text-[12px]">{t("common.email")}</Label>
                <Input value={user?.email ?? ""} readOnly disabled />
              </div>
            </div>
            <Button size="sm" variant="outline" onClick={saveAccount} disabled={accountBusy}>
              {accountBusy && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
              {t("settings.saveAccount")}
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{t("settings.dataPrivacy")}</CardTitle>
            <CardDescription>{t("settings.dataHint")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Button size="sm" variant="outline" onClick={exportData}>
              <Download className="mr-1.5 size-3.5" />
              {t("settings.export")}
            </Button>
            <p className="text-[11px] leading-relaxed text-muted-foreground">{t("settings.dataNote")}</p>
          </CardContent>
        </Card>

        <AccountDeletionCard workspaceId={workspace.id} />
      </TabsContent>
      </Tabs>
    </div>
  );
}
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Info, Share2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/app/EmptyState";
import ConnectionCard from "@/components/social/ConnectionCard";
import ProviderCard from "@/components/social/ProviderCard";
import ConnectSimulationDialog from "@/components/social/ConnectSimulationDialog";
import ConnectProviderWizard from "@/components/social/ConnectProviderWizard";
import { getProviderReadiness } from "@/lib/provider-setup-fns";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { BLOCKED_PROVIDERS, SIMULATION_PROVIDER } from "@/lib/social/providers";
import { expiryState } from "@/lib/social/format";
import {
  connectSimulationAccount,
  disconnectSocialConnection,
  listSocialConnections,
  reconnectSocialConnection,
  requestProviderAuthorization,
  validateSocialConnection,
} from "@/lib/social-fns";
import { useTranslation } from "@/i18n/LanguageProvider";

export const Route = createFileRoute("/_authed/social")({
  head: () => ({ meta: [{ title: "Social Accounts — PostPilot" }] }),
  component: SocialAccountsPage,
});

function SocialAccountsPage() {
  const t = useTranslation();
  const { workspace, loading } = useWorkspace();
  const [connections, setConnections] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState("");
  const [connectOpen, setConnectOpen] = useState(false);
  const [connectError, setConnectError] = useState("");
  const [connecting, setConnecting] = useState(false);
  const [requirements, setRequirements] = useState(null);
  const [requirementsError, setRequirementsError] = useState("");
  const [readiness, setReadiness] = useState(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardProvider, setWizardProvider] = useState("");

  const refresh = async () => {
    if (!workspace?.id) return;
    setConnections(await listSocialConnections({ data: { workspace_id: workspace.id } }));
  };

  useEffect(() => {
    refresh().catch((e) => setError(e?.message ?? t("social.loadError")));
  }, [workspace?.id]);

  useEffect(() => {
    getProviderReadiness({ data: {} })
      .then(setReadiness)
      .catch(() => setReadiness(null));
  }, []);

  async function connect(payload) {
    setConnecting(true);
    setConnectError("");
    try {
      const created = await connectSimulationAccount({ data: { workspace_id: workspace.id, ...payload } });
      setConnectOpen(false);
      setNotice(t("social.connectedNotice", { name: created.display_name }));
      await refresh();
    } catch (err) {
      setConnectError(err?.message ?? t("social.connectError"));
    } finally {
      setConnecting(false);
    }
  }

  async function run(id, action, message) {
    setBusyId(id);
    setError("");
    setNotice("");
    try {
      await action({ data: { workspace_id: workspace.id, id } });
      setNotice(message);
      await refresh();
    } catch (err) {
      setError(err?.message ?? t("social.actionError"));
    } finally {
      setBusyId("");
    }
  }

  /**
   * Validation now answers with the provider's own verdict, so the page reports what was
   * found (valid, reauthorization needed, missing permissions, provider unreachable)
   * instead of a fixed "validated" message.
   */
  async function runValidation(id) {
    setBusyId(id);
    setError("");
    setNotice("");
    try {
      const result = await validateSocialConnection({ data: { workspace_id: workspace.id, id } });
      const verdict = result?.verification;
      const where =
        verdict?.source === "graph_debug_token"
          ? t("social.whereMeta")
          : verdict?.source === "simulation"
            ? t("social.whereSimulation")
            : t("social.whereProvider");
      if (verdict?.ok) {
        const expires = verdict.expires_at
          ? t("social.verdictExpires", { date: verdict.expires_at.slice(0, 10) })
          : "";
        setNotice(`${t("social.verdictValid", { where })}${expires}`);
      } else {
        setError(
          t("social.verdictInvalid", {
            where,
            message: verdict?.message ?? t("social.verdictUnverified"),
          }),
        );
      }
      await refresh();
    } catch (err) {
      setError(err?.message ?? t("social.actionError"));
    } finally {
      setBusyId("");
    }
  }

  async function explain(provider) {
    setRequirementsError("");
    setRequirements({
      label: provider.label,
      reason: provider.requirementKey ? t(provider.requirementKey) : provider.blockedReason,
      requirements: [],
      scopes: provider.requiredScopes,
    });
    try {
      const plan = await requestProviderAuthorization({ data: { workspace_id: workspace.id, provider: provider.id } });
      setRequirements({ label: provider.label, reason: plan.reason, requirements: plan.requirements, scopes: plan.scopes });
    } catch (err) {
      setRequirementsError(err?.message ?? t("social.requirementsError"));
    }
  }

  if (loading || connections === null) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-56 rounded-2xl" />
        ))}
      </div>
    );
  }

  const connected = connections.filter((c) => c.status === "connected");
  const expiring = connections.filter((c) => ["soon", "expired"].includes(expiryState(c.token_expires_at)));
  const attention = connections.filter((c) => ["expired", "needs_attention", "error"].includes(c.status));

  return (
    <div>
      <PageHeader
        title={t("social.title")}
        description={t("social.subtitle")}
        actions={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="rounded-full"
              onClick={() => {
                setWizardProvider("");
                setWizardOpen(true);
              }}
            >
              {t("social.connectPlatform")}
            </Button>
            <Button size="sm" className="rounded-full" onClick={() => setConnectOpen(true)}>
              <Sparkles className="mr-1 size-3.5" />
              {t("social.connectSimulation")}
            </Button>
          </div>
        }
      />

      <div className="mb-6 flex items-start gap-2 rounded-xl border border-primary/20 bg-accent/60 px-3.5 py-2.5 text-[12px] leading-relaxed text-accent-foreground">
        <Info className="mt-0.5 size-4 shrink-0" />
        <p>
          {t("social.info")}{" "}
          <Link to="/publishing" className="font-medium underline underline-offset-2">
            {t("social.infoLink")}
          </Link>
          .
        </p>
      </div>

      {notice && (
        <p className="mb-4 rounded-lg border border-border bg-muted/60 px-3 py-2 text-[12px] text-foreground">{notice}</p>
      )}
      {error && (
        <p className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
          {error}
        </p>
      )}

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        {[
          { label: t("social.statConnected"), value: connected.length },
          { label: t("social.statExpiring"), value: expiring.length },
          { label: t("social.statAttention"), value: attention.length },
        ].map((stat) => (
          <Card key={stat.label}>
            <CardContent className="p-4">
              <p className="text-[11.5px] text-muted-foreground">{stat.label}</p>
              <p className="mt-1 font-display text-xl font-semibold">{stat.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <section className="mb-8">
        <h2 className="mb-3 font-display text-sm font-semibold">{t("social.sectionConnected")}</h2>
        {connections.length === 0 ? (
          <EmptyState
            icon={Share2}
            title={t("social.noAccountsTitle")}
            body={t("social.noAccountsBody")}
            action={<Button onClick={() => setConnectOpen(true)}>{t("social.connectSimulationAccount")}</Button>}
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {connections.map((connection) => (
              <ConnectionCard
                key={connection.id}
                connection={connection}
                busy={busyId === connection.id}
                onValidate={() => runValidation(connection.id)}
                onReconnect={() =>
                  run(connection.id, reconnectSocialConnection, t("social.reconnectedNotice"))
                }
                onDisconnect={() =>
                  run(connection.id, disconnectSocialConnection, t("social.disconnectedNotice"))
                }
              />
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-1 font-display text-sm font-semibold">{t("social.sectionPlatforms")}</h2>
        <p className="mb-3 text-[12px] text-muted-foreground">{t("social.platformsIntro")}</p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <ProviderCard
            provider={SIMULATION_PROVIDER}
            connectedCount={connections.filter((c) => c.provider === "simulation").length}
            onSimulate={() => setConnectOpen(true)}
            onExplain={() => {}}
          />
          {BLOCKED_PROVIDERS.map((provider) => (
            <ProviderCard
              key={provider.id}
              provider={provider}
              connectedCount={0}
              readiness={readiness?.providers?.find((row) => row.id === provider.id)}
              onSimulate={() => {}}
              onExplain={explain}
              onConnect={(chosen) => {
                setWizardProvider(chosen.id);
                setWizardOpen(true);
              }}
            />
          ))}
        </div>
      </section>

      <ConnectProviderWizard
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        workspaceId={workspace?.id}
        readiness={readiness}
        connections={connections}
        initialProvider={wizardProvider}
        onRefresh={refresh}
      />

      <ConnectSimulationDialog
        open={connectOpen}
        onOpenChange={setConnectOpen}
        onSubmit={connect}
        busy={connecting}
        error={connectError}
      />

      <Dialog open={!!requirements} onOpenChange={(open) => !open && setRequirements(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("social.notAvailable", { label: requirements?.label ?? "" })}</DialogTitle>
            <DialogDescription>{requirements?.reason}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-[12px]">
            <div>
              <p className="font-medium">{t("social.whatRequires")}</p>
              <ul className="mt-1 list-disc space-y-1 pl-4 text-muted-foreground">
                {(requirements?.requirements ?? []).map((item) => (
                  <li key={item}>{item}</li>
                ))}
                {requirements?.requirements?.length === 0 && <li>{t("social.loadingRequirements")}</li>}
              </ul>
            </div>
            <div>
              <p className="font-medium">{t("social.scopesPlanned")}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {(requirements?.scopes ?? []).map((scope) => (
                  <span key={scope} className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[10.5px] text-muted-foreground">
                    {scope}
                  </span>
                ))}
              </div>
            </div>
            {requirementsError && <p className="text-destructive">{requirementsError}</p>}
            <p className="text-[11px] text-muted-foreground">{t("social.noCredentialNote")}</p>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
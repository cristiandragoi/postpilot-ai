import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Building2, FileText, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/app/EmptyState";
import StudioForm from "@/components/content/StudioForm";
import ContentCard from "@/components/content/ContentCard";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { generateContent, getUsage, listBrands, listCampaigns, listCategories, listContent } from "@/lib/server-fns";
import { useTranslation } from "@/i18n/LanguageProvider";

export const Route = createFileRoute("/_authed/studio")({
  validateSearch: (search) => ({
    brand: typeof search.brand === "string" ? search.brand : undefined,
    campaign: typeof search.campaign === "string" ? search.campaign : undefined,
  }),
  head: () => ({ meta: [{ title: "AI Content Studio — PostPilot" }] }),
  component: StudioPage,
});

function StudioPage() {
  const t = useTranslation();
  const { workspace, loading } = useWorkspace();
  const { brand: brandParam, campaign: campaignParam } = Route.useSearch();

  const [brands, setBrands] = useState(null);
  const [categories, setCategories] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [usage, setUsage] = useState(null);
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadRecent = async (workspaceId) => {
    const recent = await listContent({ data: { workspace_id: workspaceId, limit: 6 } });
    setResults(recent);
  };

  useEffect(() => {
    if (!workspace?.id) return;
    let alive = true;
    Promise.all([
      listBrands({ data: { workspace_id: workspace.id } }),
      listCategories({ data: { workspace_id: workspace.id } }),
      listCampaigns({ data: { workspace_id: workspace.id } }),
      getUsage({ data: { workspace_id: workspace.id } }),
      listContent({ data: { workspace_id: workspace.id, limit: 6 } }),
    ])
      .then(([b, c, cp, u, recent]) => {
        if (!alive) return;
        setBrands(b);
        setCategories(c);
        setCampaigns(cp);
        setUsage(u);
        setResults(recent);
      })
      .catch((e) => alive && setError(e?.message ?? "Could not load the studio"));
    return () => {
      alive = false;
    };
  }, [workspace?.id]);

  const generate = async (payload) => {
    setBusy(true);
    setError("");
    try {
      const res = await generateContent({ data: { workspace_id: workspace.id, ...payload } });
      setResults((prev) => [...res.items, ...prev]);
      setUsage({
        used: res.usage.used,
        limit: res.usage.limit,
        remaining: Math.max(0, res.usage.limit - res.usage.used),
      });
      toast.success(`${res.items.length} draft${res.items.length === 1 ? "" : "s"} generated`);
    } catch (e) {
      setError(e?.message ?? "Generation failed");
    } finally {
      setBusy(false);
    }
  };

  const handleUpdated = (updated) => {
    if (updated.__refresh) {
      loadRecent(workspace.id).catch(() => {});
      return;
    }
    setResults((prev) => prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)));
  };

  if (loading || brands === null) {
    return (
      <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
        <Skeleton className="h-[560px] rounded-2xl" />
        <div className="space-y-4">
          <Skeleton className="h-56 rounded-2xl" />
          <Skeleton className="h-56 rounded-2xl" />
        </div>
      </div>
    );
  }

  if (brands.length === 0) {
    return (
      <div>
        <PageHeader
          title={t("studio.title")}
          description={t("studio.description")}
        />
        <EmptyState
          icon={Building2}
          title={t("studio.noBrandTitle")}
          body="The studio uses the brand's voice, audience and guardrails as context. Without one, it would have to guess."
          action={
            <Button asChild>
              <Link to="/brands">{t("studio.noBrandAction")}</Link>
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={t("studio.title")}
        description={t("studio.descriptionFull")}
      />

      {error && (
        <p className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
          {error}
        </p>
      )}

      <div className="grid items-start gap-4 lg:grid-cols-[380px_1fr]">
        <div className="lg:sticky lg:top-20">
          <StudioForm
            brands={brands}
            categories={categories}
            campaigns={campaigns}
            initialBrand={brandParam}
            initialCampaign={campaignParam}
            onSubmit={generate}
            busy={busy}
            usage={usage}
          />
          <p className="mt-3 px-1 text-[10.5px] leading-relaxed text-muted-foreground">
            Generated copy is a first draft. Regulated topics are flagged for review, and any factual claim needs a
            human check before it goes out.
          </p>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold">
              {results.length ? "Your content" : "Nothing generated yet"}
            </h2>
            <Button asChild variant="ghost" size="sm" className="text-[11px]">
              <Link to="/drafts">
                <FileText className="mr-1 size-3" />
                All content
              </Link>
            </Button>
          </div>

          {results.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title={t("studio.emptyTitle")}
              body="Pick a brand, choose a format and generate. You can edit any section, regenerate one part, or add it straight to the calendar."
            />
          ) : (
            results.map((item) => (
              <ContentCard
                key={item.id}
                item={item}
                workspaceId={workspace.id}
                onUpdated={handleUpdated}
                onDeleted={(id) => setResults((prev) => prev.filter((i) => i.id !== id))}
              />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
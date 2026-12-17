import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Lightbulb, Loader2, Plus, Search, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/app/EmptyState";
import IdeaCard, { ideaStatusLabel } from "@/components/ideas/IdeaCard";
import GenerateIdeasDialog from "@/components/ideas/GenerateIdeasDialog";
import NewIdeaDialog from "@/components/ideas/NewIdeaDialog";
import EditIdeaDialog from "@/components/ideas/EditIdeaDialog";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { listBrands, listCampaigns, getUsage } from "@/lib/server-fns";
import { listProjects } from "@/lib/research-fns";
import {
  listIdeas,
  generateIdeas,
  createIdea,
  updateIdea,
  duplicateIdea,
  deleteIdea,
  convertIdeaToContent,
} from "@/lib/ideas-fns";
import { PLATFORMS } from "@/lib/content-meta";
import { useTranslation } from "@/i18n/LanguageProvider";

export const Route = createFileRoute("/_authed/ideas")({
  head: () => ({ meta: [{ title: "Content Ideas — PostPilot" }] }),
  component: IdeasPage,
});

const FILTER_STATUS = [
  { id: "all", label: "All statuses" },
  { id: "new", label: "New" },
  { id: "saved", label: "Saved" },
  { id: "in_development", label: "In development" },
  { id: "converted", label: "Converted" },
  { id: "archived", label: "Archived" },
];

function IdeasPage() {
  const t = useTranslation();
  const { workspace, loading: wsLoading } = useWorkspace();
  const navigate = useNavigate();
  const [ideas, setIdeas] = useState([]);
  const [brands, setBrands] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [projects, setProjects] = useState([]);
  const [usage, setUsage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [platform, setPlatform] = useState("all");
  const [sort, setSort] = useState("newest");
  const [favourite, setFavourite] = useState(false);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [manualBusy, setManualBusy] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [generating, setGenerating] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  // Guards against a double submit landing two batches before the button re-renders.
  const submitting = useRef(false);

  const workspaceId = workspace?.id;

  const loadIdeas = useCallback(async () => {
    if (!workspaceId) return;
    const rows = await listIdeas({
      data: {
        workspace_id: workspaceId,
        status: status === "all" ? undefined : status,
        platform: platform === "all" ? undefined : platform,
        search: search.trim() || undefined,
        sort,
        favourite: favourite || undefined,
      },
    });
    setIdeas(rows);
  }, [workspaceId, status, platform, search, sort, favourite]);

  useEffect(() => {
    if (!workspaceId) return;
    let alive = true;
    setLoading(true);
    Promise.all([
      listBrands({ data: { workspace_id: workspaceId } }),
      listCampaigns({ data: { workspace_id: workspaceId } }),
      listProjects({ data: { workspace_id: workspaceId } }),
      getUsage({ data: { workspace_id: workspaceId } }),
    ])
      .then(([brandRows, campaignRows, projectRows, usageRow]) => {
        if (!alive) return;
        setBrands(brandRows);
        setCampaigns(campaignRows);
        setProjects(projectRows);
        setUsage(usageRow);
      })
      .catch((e) => alive && setError(e?.message ?? "Could not load ideas"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [workspaceId]);

  useEffect(() => {
    if (!workspaceId) return;
    const timer = setTimeout(() => {
      loadIdeas().catch((e) => setError(e?.message ?? "Could not load ideas"));
    }, search ? 350 : 0);
    return () => clearTimeout(timer);
  }, [workspaceId, loadIdeas, search]);

  const generate = async (values) => {
    if (submitting.current) return;
    submitting.current = true;
    setGenerating(true);
    setError("");
    try {
      const res = await generateIdeas({
        data: { workspace_id: workspaceId, ...values, request_id: `${workspaceId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}` },
      });
      setGenerateOpen(false);
      if (res.usage) setUsage((u) => ({ ...(u ?? {}), used: res.usage.used, limit: res.usage.limit }));
      await loadIdeas();
      toast.success(`${res.ideas.length} ideas added`);
    } catch (e) {
      setError(e?.message ?? "Could not generate ideas");
    } finally {
      submitting.current = false;
      setGenerating(false);
    }
  };

  const addManual = async (values) => {
    if (manualBusy) return;
    setManualBusy(true);
    try {
      await createIdea({
        data: { workspace_id: workspaceId, brand_id: brands[0]?.id || undefined, ...values },
      });
      setNewOpen(false);
      await loadIdeas();
      toast.success("Idea added");
    } catch (e) {
      toast.error(e?.message ?? "Could not add the idea");
    } finally {
      setManualBusy(false);
    }
  };

  const patch = async (idea, values, successMessage) => {
    setBusyId(idea.id);
    try {
      const updated = await updateIdea({ data: { workspace_id: workspaceId, id: idea.id, patch: values } });
      setIdeas((prev) => prev.map((row) => (row.id === idea.id ? { ...row, ...updated } : row)));
      if (successMessage) toast.success(successMessage);
      return updated;
    } catch (e) {
      toast.error(e?.message ?? "Could not update the idea");
      return null;
    } finally {
      setBusyId(null);
    }
  };

  const convert = async (idea) => {
    setBusyId(idea.id);
    try {
      const res = await convertIdeaToContent({ data: { workspace_id: workspaceId, id: idea.id } });
      if (res.usage) setUsage((u) => ({ ...(u ?? {}), used: res.usage.used, limit: res.usage.limit }));
      toast.success("Draft created from the idea");
      navigate({ to: "/content/$contentId", params: { contentId: res.item.id } });
    } catch (e) {
      toast.error(e?.message ?? "Could not convert the idea");
    } finally {
      setBusyId(null);
    }
  };

  const duplicate = async (idea) => {
    setBusyId(idea.id);
    try {
      await duplicateIdea({ data: { workspace_id: workspaceId, id: idea.id } });
      await loadIdeas();
      toast.success("Idea duplicated");
    } catch (e) {
      toast.error(e?.message ?? "Could not duplicate the idea");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusyId(deleting.id);
    try {
      await deleteIdea({ data: { workspace_id: workspaceId, id: deleting.id } });
      setIdeas((prev) => prev.filter((row) => row.id !== deleting.id));
      setDeleting(null);
      toast.success("Idea deleted");
    } catch (e) {
      toast.error(e?.message ?? "Could not delete the idea");
    } finally {
      setBusyId(null);
    }
  };

  const saveEdit = async (values) => {
    if (!editing) return;
    const updated = await patch(editing, values, "Idea updated");
    if (updated) setEditing(null);
  };

  if (wsLoading) return <Skeleton className="h-64 rounded-xl" />;

  const favourites = ideas.filter((i) => i.favourite).length;

  return (
    <div>
      <PageHeader
        title={t("ideas.title")}
        description={t("ideas.description")}
        actions={
          <div className="flex items-center gap-2">
            {usage && (
              <span className="hidden text-[11px] text-muted-foreground sm:inline">
                {Math.max(0, usage.limit - usage.used)} of {usage.limit} AI actions left
              </span>
            )}
            <Button
              size="sm"
              variant="outline"
              onClick={() => setNewOpen(true)}
              className="gap-1.5"
              aria-label={t("ideas.addIdea")}
            >
              <Plus className="size-3.5" />
              New idea
            </Button>
            <Button
              size="sm"
              onClick={() => setGenerateOpen(true)}
              className="gap-1.5"
              disabled={loading || brands.length === 0}
              aria-label={t("ideas.generate")}
              title={
                loading
                  ? "Loading your brand profiles…"
                  : brands.length === 0
                    ? "Create a brand profile first"
                    : "Generate ideas from your brand profile"
              }
            >
              {loading ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
              Generate ideas
            </Button>
          </div>
        }
      />

      {!loading && brands.length === 0 && (
        <Card className="mb-3 p-4 text-[12.5px] text-muted-foreground">
          Create a brand profile first — every generated idea is grounded in it.
        </Card>
      )}

      <Card className="mb-3 flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("ideas.searchPlaceholder")}
            className="h-8 pl-8 text-xs"
            maxLength={120}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="h-8 w-[150px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {FILTER_STATUS.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={platform} onValueChange={setPlatform}>
            <SelectTrigger className="h-8 w-[130px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("ideas.allPlatforms")}</SelectItem>
              {PLATFORMS.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger className="h-8 w-[130px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="newest">{t("ideas.sortNewest")}</SelectItem>
              <SelectItem value="relevance">{t("ideas.sortRelevance")}</SelectItem>
              <SelectItem value="title">{t("ideas.sortTitle")}</SelectItem>
            </SelectContent>
          </Select>
          <Button
            size="sm"
            variant={favourite ? "default" : "outline"}
            className="h-8 gap-1 px-2 text-xs"
            onClick={() => setFavourite((v) => !v)}
          >
            <Star className={favourite ? "size-3.5 fill-current" : "size-3.5"} />
            {t("ideas.favourites")}{favourites ? ` (${favourites})` : ""}
          </Button>
        </div>
      </Card>

      {error && (
        <p className="mb-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
          {error}
        </p>
      )}

      {loading ? (
        <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-52 rounded-xl" />
          ))}
        </div>
      ) : ideas.length === 0 ? (
        <EmptyState
          icon={Lightbulb}
          title={t("ideas.emptyTitle")}
          body={t("ideas.emptyBody")}
          action={
            <Button
              size="sm"
              onClick={() => setGenerateOpen(true)}
              disabled={loading || brands.length === 0}
              className="gap-1.5"
              aria-label={t("ideas.generate")}
              title={brands.length === 0 ? t("ideas.needsBrand") : t("ideas.generateTitle")}
            >
              {loading ? <Loader2 className="size-3.5 animate-spin" /> : <Plus className="size-3.5" />}
              {t("ideas.generate")}
            </Button>
          }
        />
      ) : (
        <div className="grid gap-2.5 md:grid-cols-2 xl:grid-cols-3">
          {ideas.map((idea) => (
            <IdeaCard
              key={idea.id}
              idea={idea}
              busy={busyId === idea.id}
              onFavourite={(i) => patch(i, { favourite: !i.favourite })}
              onEdit={setEditing}
              onDuplicate={duplicate}
              onDelete={setDeleting}
              onConvert={convert}
              onStatus={(i, next) => patch(i, { status: next }, ideaStatusLabel(t, next))}
            />
          ))}
        </div>
      )}

      <NewIdeaDialog open={newOpen} onOpenChange={setNewOpen} busy={manualBusy} onSubmit={addManual} />

      <GenerateIdeasDialog
        open={generateOpen}
        onOpenChange={setGenerateOpen}
        brands={brands}
        campaigns={campaigns}
        projects={projects}
        busy={generating}
        error={error}
        onSubmit={generate}
      />

      <EditIdeaDialog
        idea={editing}
        onOpenChange={(open) => !open && setEditing(null)}
        busy={busyId === editing?.id}
        onSubmit={saveEdit}
      />

      <Dialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("ideas.deleteTitle")}</DialogTitle>
            <DialogDescription>
              “{deleting?.title}” is removed permanently. A draft that was already created from it stays untouched.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)} disabled={!!busyId}>
              Keep it
            </Button>
            <Button variant="destructive" onClick={remove} disabled={!!busyId}>
              {busyId ? <Loader2 className="size-3.5 animate-spin" /> : "Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
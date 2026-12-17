import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Loader2, Megaphone, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import PageHeader from "@/components/app/PageHeader";
import EmptyState from "@/components/app/EmptyState";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { createCampaign, listCampaigns, listContent } from "@/lib/server-fns";
import { useTranslation } from "@/i18n/LanguageProvider";

export const Route = createFileRoute("/_authed/campaigns")({
  head: () => ({ meta: [{ title: "Campaigns — PostPilot" }] }),
  component: CampaignsPage,
});

const STATUS_STYLE = {
  planned: "bg-muted text-muted-foreground",
  active: "bg-[hsl(150_55%_94%)] text-[hsl(155_65%_26%)] dark:bg-[hsl(155_40%_16%)] dark:text-[hsl(150_60%_76%)]",
  paused: "bg-[hsl(43_95%_94%)] text-[hsl(35_85%_32%)] dark:bg-[hsl(35_50%_18%)] dark:text-[hsl(43_95%_78%)]",
  completed: "bg-accent text-accent-foreground",
};

function CampaignsPage() {
  const t = useTranslation();
  const { workspace, loading } = useWorkspace();
  const [campaigns, setCampaigns] = useState(null);
  const [content, setContent] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", objective: "", description: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = async () => {
    if (!workspace?.id) return;
    const [c, items] = await Promise.all([
      listCampaigns({ data: { workspace_id: workspace.id } }),
      listContent({ data: { workspace_id: workspace.id, limit: 300 } }),
    ]);
    setCampaigns(c);
    setContent(items);
  };

  useEffect(() => {
    refresh().catch((e) => setError(e?.message ?? t("camp.loadError")));
  }, [workspace?.id]);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await createCampaign({ data: { workspace_id: workspace.id, ...form } });
      setForm({ name: "", objective: "", description: "" });
      setOpen(false);
      await refresh();
    } catch (err) {
      setError(err?.message ?? t("camp.createError"));
    } finally {
      setBusy(false);
    }
  }

  if (loading || campaigns === null) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-40 rounded-2xl" />
        ))}
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title={t("camp.title")}
        description={t("camp.description")}
        actions={
          <Button size="sm" className="rounded-full" onClick={() => setOpen(true)}>
            <Plus className="mr-1 size-3.5" />
            {t("camp.newTitle")}
          </Button>
        }
      />

      {error && (
        <p className="mb-4 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[12px] text-destructive">
          {error}
        </p>
      )}

      {campaigns.length === 0 ? (
        <EmptyState
          icon={Megaphone}
          title={t("camp.empty.title")}
          body={t("camp.empty.body")}
          action={<Button onClick={() => setOpen(true)}>{t("camp.create")}</Button>}
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {campaigns.map((c) => {
            const count = content.filter((i) => i.campaign_id === c.id).length;
            return (
              <Card key={c.id}>
                <CardContent className="p-5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-display text-sm font-semibold">{c.name}</p>
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${STATUS_STYLE[c.status] ?? ""}`}>
                      {t(`status.${c.status}`)}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-[12.5px] leading-relaxed text-muted-foreground">
                    {c.objective || c.description || t("camp.noObjective")}
                  </p>
                  <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                    <span className="text-[11px] text-muted-foreground">
                      {t("common.countItems", { count })}
                    </span>
                    <Button asChild size="sm" variant="ghost" className="h-7 text-[11px]">
                      <Link to="/studio" search={{ campaign: c.id }}>
                        {t("camp.addContent")}
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("camp.newTitle")}</DialogTitle>
            <DialogDescription>{t("camp.newDescription")}</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-3">
            <div>
              <Label className="text-[12px]">{t("camp.name")}</Label>
              <Input
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                required
                maxLength={120}
                placeholder={t("camp.namePlaceholder")}
              />
            </div>
            <div>
              <Label className="text-[12px]">{t("camp.objective")}</Label>
              <Input
                value={form.objective}
                onChange={(e) => setForm((f) => ({ ...f, objective: e.target.value }))}
                placeholder={t("camp.objectivePlaceholder")}
              />
            </div>
            <div>
              <Label className="text-[12px]">{t("camp.descriptionLabel")}</Label>
              <Textarea
                value={form.description}
                onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                rows={2}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={busy || !form.name.trim()}>
                {busy && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
                {t("camp.createButton")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
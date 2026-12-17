import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Copy, LayoutTemplate, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import PageHeader from "@/components/app/PageHeader";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { PLATFORMS } from "@/lib/content-meta";
import { deleteTemplate, listTemplates, saveTemplate } from "@/lib/template-fns";

export const Route = createFileRoute("/_authed/templates")({
  head: () => ({ meta: [{ title: "Templates — PostPilot" }] }),
  component: TemplatesPage,
});

const EMPTY = { name: "", kind: "post", platform: "instagram", body: "" };

function TemplatesPage() {
  const { workspace } = useWorkspace();
  const [rows, setRows] = useState([]);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = async () => {
    if (!workspace?.id) return;
    const list = await listTemplates({ data: { workspace_id: workspace.id } });
    setRows(list);
    return list;
  };

  useEffect(() => {
    load().catch((err) => setError(err.message || "Could not load templates"));
  }, [workspace?.id]);

  const open = (row) => {
    setSelected(row.id);
    setForm({ name: row.name, kind: row.kind, platform: row.platform || "instagram", body: row.body });
  };

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const saved = await saveTemplate({ data: { workspace_id: workspace.id, id: selected || undefined, ...form } });
      const list = await load();
      open(list.find((row) => row.id === saved.id) || saved);
      toast.success("Template saved");
    } catch (err) {
      setError(err.message || "Could not save the template");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await deleteTemplate({ data: { workspace_id: workspace.id, id: selected } });
      setSelected(null);
      setForm(EMPTY);
      await load();
    } catch (err) {
      setError(err.message || "Could not delete the template");
    } finally {
      setBusy(false);
    }
  };

  const reuse = async () => {
    await navigator.clipboard.writeText(form.body);
    toast.success("Template copied. Paste it into the studio.");
  };

  return (
    <div>
      <PageHeader title="Templates" description="Saved starting points for posts, scripts, and captions." />
      {error && <p className="mb-3 text-[12px] text-destructive">{error}</p>}
      <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
        <Card className="max-h-[36rem] space-y-1 overflow-y-auto p-2">
          <Button type="button" size="sm" variant="ghost" className="w-full justify-start" onClick={() => { setSelected(null); setForm(EMPTY); }}>
            New template
          </Button>
          {rows.map((row) => (
            <button
              key={row.id}
              type="button"
              onClick={() => open(row)}
              className={`w-full rounded-lg px-3 py-2 text-left ${selected === row.id ? "bg-muted" : "hover:bg-muted/60"}`}
            >
              <span className="block text-[13px] font-medium">{row.name}</span>
              <span className="text-[11px] capitalize text-muted-foreground">{row.kind}{row.platform ? ` · ${row.platform}` : ""}</span>
            </button>
          ))}
        </Card>
        <Card className="space-y-3 p-4">
          <div className="flex items-center gap-2 text-sm font-medium">
            <LayoutTemplate className="size-4" />
            {selected ? "Edit template" : "New template"}
          </div>
          <div>
            <Label className="text-[12px]">Name</Label>
            <Input value={form.name} maxLength={120} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <Label className="text-[12px]">Kind</Label>
              <Select value={form.kind} onValueChange={(kind) => setForm({ ...form, kind })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="post">Post</SelectItem>
                  <SelectItem value="script">Script</SelectItem>
                  <SelectItem value="caption">Caption</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[12px]">Platform</Label>
              <Select value={form.platform} onValueChange={(platform) => setForm({ ...form, platform })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PLATFORMS.map((platform) => (
                    <SelectItem key={platform.id} value={platform.id}>{platform.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label className="text-[12px]">Content</Label>
            <Textarea rows={12} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" onClick={save} disabled={busy || form.name.trim().length < 2 || !form.body.trim()}>Save</Button>
            <Button type="button" size="sm" variant="outline" onClick={reuse} disabled={!form.body.trim()}>
              <Copy className="mr-1.5 size-3.5" /> Reuse
            </Button>
            {selected && (
              <Button type="button" size="sm" variant="ghost" onClick={remove} disabled={busy}>
                <Trash2 className="mr-1.5 size-3.5" /> Delete
              </Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

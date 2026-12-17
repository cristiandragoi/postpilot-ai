import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Check, CheckSquare } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import PageHeader from "@/components/app/PageHeader";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { updateContent } from "@/lib/server-fns";
import { loadApprovalQueue } from "@/lib/approval-fns";

export const Route = createFileRoute("/_authed/approval")({
  head: () => ({ meta: [{ title: "Approval Queue — PostPilot" }] }),
  component: ApprovalPage,
});

function ApprovalPage() {
  const { workspace } = useWorkspace();
  const [waiting, setWaiting] = useState([]);
  const [approved, setApproved] = useState([]);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  const load = async () => {
    if (!workspace?.id) return;
    const data = await loadApprovalQueue({ data: { workspace_id: workspace.id } });
    setWaiting(data.waiting);
    setApproved(data.approved);
  };

  useEffect(() => {
    load().catch((err) => setError(err.message || "Could not load the approval queue"));
  }, [workspace?.id]);

  const setStatus = async (item, status) => {
    setBusyId(item.id);
    setError("");
    try {
      await updateContent({ data: { id: item.id, workspace_id: workspace.id, patch: { status } } });
      await load();
      toast.success(status === "approved" ? "Approved" : "Sent back to draft");
    } catch (err) {
      setError(err.message || "Could not update that item");
    } finally {
      setBusyId("");
    }
  };

  return (
    <div>
      <PageHeader
        title="Approval Queue"
        description="Review drafts, scripts, and posts before they go out."
      />
      {error && <p className="mb-3 text-[12px] text-destructive">{error}</p>}
      <div className="space-y-3">
        {waiting.length === 0 && (
          <Card className="p-6 text-sm text-muted-foreground">
            Nothing is waiting. New drafts from the studio land here when they need a review.
          </Card>
        )}
        {waiting.map((item) => (
          <Card key={item.id} className="space-y-2 p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-medium">{item.title || "Untitled"}</p>
                <p className="text-[11px] capitalize text-muted-foreground">
                  {item.platform || "any"} · {item.format || item.status}
                </p>
              </div>
              <div className="flex gap-2">
                <Button type="button" size="sm" disabled={busyId === item.id} onClick={() => setStatus(item, "approved")}>
                  <Check className="mr-1.5 size-3.5" /> Approve
                </Button>
                <Button type="button" size="sm" variant="outline" disabled={busyId === item.id} onClick={() => setStatus(item, "draft")}>
                  Send back
                </Button>
              </div>
            </div>
            {item.hook && <p className="text-[13px]">{item.hook}</p>}
            {item.body && <p className="whitespace-pre-wrap text-[12.5px] text-muted-foreground">{item.body}</p>}
            {item.caption && <p className="text-[12.5px]">{item.caption}</p>}
            <Link to="/content/$contentId" params={{ contentId: item.id }} className="text-[12px] text-primary hover:underline">
              Open full draft
            </Link>
          </Card>
        ))}
        {approved.length > 0 && (
          <div className="pt-2">
            <p className="mb-2 flex items-center gap-1.5 text-[12px] font-medium text-muted-foreground">
              <CheckSquare className="size-3.5" /> Approved
            </p>
            {approved.map((item) => (
              <p key={item.id} className="py-1 text-[13px]">{item.title}</p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

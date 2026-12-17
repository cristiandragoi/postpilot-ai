import { useEffect, useState } from "react";
import { AlertTriangle, Loader2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { getDeletionPreview, requestAccountDeletion } from "@/lib/account-fns";
import { useTranslation } from "@/i18n/LanguageProvider";

/**
 * Account deletion: consequences first, then an explicit typed confirmation, then a
 * tracked request. It never pretends the login is gone when only the data is cleared.
 */
export default function AccountDeletionCard({ workspaceId }) {
  const t = useTranslation();
  const [preview, setPreview] = useState(null);
  const [phrase, setPhrase] = useState("");
  const [reason, setReason] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);

  const load = () => {
    if (!workspaceId) return;
    getDeletionPreview({ data: { workspace_id: workspaceId } })
      .then(setPreview)
      .catch(() => setPreview(null));
  };

  useEffect(load, [workspaceId]);

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await requestAccountDeletion({
        data: { workspace_id: workspaceId, confirmation: phrase, reason },
      });
      setDone(result);
      setOpen(false);
      toast.success(t("deletion.toastRecorded"));
      load();
    } catch (e) {
      setError(e?.message ?? t("deletion.errorRecorded"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="border-destructive/30">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm">
          <ShieldAlert className="size-4 text-destructive" />
          {t("deletion.title")}
        </CardTitle>
        <CardDescription>{t("deletion.description")}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {preview && (
          <ul className="space-y-1 text-[12px] text-muted-foreground">
            <li>
              • {t("deletion.bulletScheduled")}
              {preview.scheduled_jobs ? ` (${preview.scheduled_jobs})` : ""}.
            </li>
            <li>
              • {t("deletion.bulletConnections")}
              {preview.owned_connections ? ` (${preview.owned_connections})` : ""}.
            </li>
            <li>
              •{" "}
              {preview.sole_member
                ? t("deletion.bulletSoleMember")
                : t("deletion.bulletTransfer", {
                    workspace: preview.workspace_name,
                    member: preview.transfer_to || "—",
                  })}
            </li>
            <li>• {t("deletion.bulletBilling")}</li>
            <li>• {t("deletion.bulletSignIn")}</li>
          </ul>
        )}

        {preview?.pending_request && (
          <p className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-400">
            {t("deletion.pendingOpen", {
              date: new Date(preview.pending_request.created_date).toLocaleDateString("en-GB"),
            })}
          </p>
        )}

        {done ? (
          <div className="rounded-lg border bg-muted/40 px-3 py-2 text-[12px]">
            <p className="font-medium">
              {t("deletion.recorded", { reference: done.request_id.slice(0, 8) })}
            </p>
            <p className="mt-1 text-muted-foreground">{done.ownership_action}</p>
            <p className="mt-1 text-muted-foreground">
              {t("deletion.cancelledSummary", {
                jobs: done.jobs_cancelled,
                connections: done.connections_revoked,
              })}
            </p>
          </div>
        ) : !open ? (
          <Button size="sm" variant="outline" className="text-destructive" onClick={() => setOpen(true)}>
            {t("deletion.start")}
          </Button>
        ) : (
          <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
            <p className="flex items-start gap-1.5 text-[12px] text-destructive">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              {t("deletion.warning", { phrase: preview?.confirm_phrase ?? "DELETE MY ACCOUNT" })}
            </p>
            <div>
              <Label className="text-[12px]">{t("deletion.confirmLabel")}</Label>
              <Input value={phrase} onChange={(e) => setPhrase(e.target.value)} placeholder="DELETE MY ACCOUNT" />
            </div>
            <div>
              <Label className="text-[12px]">{t("deletion.reasonLabel")}</Label>
              <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={400} />
            </div>
            {error && <p className="text-[11px] text-destructive">{error}</p>}
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setOpen(false)} disabled={busy}>
                {t("deletion.cancel")}
              </Button>
              <Button size="sm" variant="destructive" onClick={submit} disabled={busy}>
                {busy && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
                {t("deletion.confirmDelete")}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
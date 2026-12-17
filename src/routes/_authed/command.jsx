import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Building2, ChevronDown, MessagesSquare, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import PageHeader from "@/components/app/PageHeader";
import ConversationList from "@/components/command/ConversationList";
import MessageList from "@/components/command/MessageList";
import CommandComposer, { SUGGESTION_KEYS } from "@/components/command/CommandComposer";
import { useWorkspace } from "@/lib/WorkspaceContext";
import { listBrands, getUsage } from "@/lib/server-fns";
import { useTranslation } from "@/i18n/LanguageProvider";
import {
  listConversations,
  createConversation,
  getConversation,
  renameConversation,
  deleteConversation,
  sendCommand,
  executeRun,
  cancelRun,
  recoverRun,
} from "@/lib/command-fns";

export const Route = createFileRoute("/_authed/command")({
  head: () => ({ meta: [{ title: "AI Command Center — PostPilot" }] }),
  component: CommandCenterPage,
});

function CommandCenterPage() {
  const t = useTranslation();
  const { workspace, loading: wsLoading } = useWorkspace();
  const [conversations, setConversations] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [activeId, setActiveId] = useState(null);
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [brands, setBrands] = useState([]);
  const [brandId, setBrandId] = useState("");
  const [usage, setUsage] = useState(null);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [busyRunId, setBusyRunId] = useState(null);
  const [error, setError] = useState("");
  const [showList, setShowList] = useState(false);

  const workspaceId = workspace?.id;
  const timezone = workspace?.timezone ?? "Europe/Berlin";

  useEffect(() => {
    if (!workspaceId) return;
    let alive = true;
    setListLoading(true);
    Promise.all([
      listConversations({ data: { workspace_id: workspaceId } }),
      listBrands({ data: { workspace_id: workspaceId } }),
      getUsage({ data: { workspace_id: workspaceId } }),
    ])
      .then(([rows, brandRows, usageRow]) => {
        if (!alive) return;
        setConversations(rows);
        setBrands(brandRows);
        setUsage(usageRow);
        setBrandId((prev) => prev || brandRows[0]?.id || "");
      })
      .catch((e) => alive && setError(e?.message ?? "Could not load the Command Center"))
      .finally(() => alive && setListLoading(false));
    return () => {
      alive = false;
    };
  }, [workspaceId]);

  const reload = useCallback(async (id) => {
    if (!id) return;
    const data = await getConversation({ data: { workspace_id: workspaceId, id } });
    setConversation(data.conversation);
    setMessages(data.messages);
  }, [workspaceId]);

  const refreshList = useCallback(async () => {
    const rows = await listConversations({ data: { workspace_id: workspaceId } });
    setConversations(rows);
  }, [workspaceId]);

  const select = async (id) => {
    setError("");
    setActiveId(id);
    setShowList(false);
    try {
      await reload(id);
    } catch (e) {
      setError(e?.message ?? "Could not open that conversation");
    }
  };

  const startNew = async () => {
    setError("");
    try {
      const row = await createConversation({ data: { workspace_id: workspaceId, brand_id: brandId || undefined } });
      setConversations((prev) => [row, ...prev]);
      setActiveId(row.id);
      setConversation(row);
      setMessages([]);
      setShowList(false);
    } catch (e) {
      setError(e?.message ?? "Could not start a conversation");
    }
  };

  const send = async () => {
    const text = input.trim();
    if (text.length < 2 || sending) return;
    setSending(true);
    setError("");
    try {
      const res = await sendCommand({
        data: {
          workspace_id: workspaceId,
          conversation_id: conversation?.id,
          brand_id: brandId || undefined,
          message: text,
          // Idempotency key: a double submit is rejected by the server instead of
          // paying for a second model call and creating a second conversation.
          request_id: `${workspaceId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        },
      });
      setInput("");
      setActiveId(res.conversation.id);
      setConversation(res.conversation);
      if (res.usage) setUsage((u) => ({ ...(u ?? {}), used: res.usage.used, limit: res.usage.limit }));
      await Promise.all([reload(res.conversation.id), refreshList()]);
    } catch (e) {
      setError(e?.message ?? "The Command Center could not answer that request");
    } finally {
      setSending(false);
    }
  };

  const execute = async (runId) => {
    setBusyRunId(runId);
    setError("");
    try {
      await executeRun({ data: { workspace_id: workspaceId, run_id: runId } });
    } catch (e) {
      setError(e?.message ?? "The plan could not be completed");
    } finally {
      await reload(conversation?.id ?? activeId);
      await refreshUsage();
      setBusyRunId(null);
    }
  };

  const cancel = async (runId) => {
    setBusyRunId(runId);
    try {
      await cancelRun({ data: { workspace_id: workspaceId, run_id: runId } });
      await reload(conversation?.id ?? activeId);
    } catch (e) {
      setError(e?.message ?? "Could not cancel the plan");
    } finally {
      setBusyRunId(null);
    }
  };

  const refreshUsage = async () => {
    try {
      const row = await getUsage({ data: { workspace_id: workspaceId } });
      setUsage(row);
    } catch {
      /* the counter refreshes on the next load */
    }
  };

  const recover = async (runId) => {
    setBusyRunId(runId);
    setError("");
    try {
      await recoverRun({ data: { workspace_id: workspaceId, run_id: runId } });
    } catch (e) {
      setError(e?.message ?? "The plan could not be recovered");
    } finally {
      await reload(conversation?.id ?? activeId);
      await refreshUsage();
      setBusyRunId(null);
    }
  };

  const rename = async (id, title) => {
    await renameConversation({ data: { workspace_id: workspaceId, id, title } });
    await refreshList();
    if (conversation?.id === id) setConversation((c) => ({ ...c, title }));
  };

  const remove = async (id) => {
    await deleteConversation({ data: { workspace_id: workspaceId, id } });
    if (activeId === id) {
      setActiveId(null);
      setConversation(null);
      setMessages([]);
    }
    await refreshList();
  };

  if (wsLoading) {
    return <Card className="h-64 animate-pulse" />;
  }

  const remaining = usage ? Math.max(0, usage.limit - usage.used) : null;

  return (
    <div>
      <PageHeader
        title={t("command.title")}
        description={t("command.description")}
        actions={
          <div className="flex items-center gap-2">
            {brands.length > 0 && (
              <Select value={brandId} onValueChange={setBrandId}>
                <SelectTrigger className="h-8 w-[190px] text-xs">
                  <Building2 className="mr-1.5 size-3.5 text-muted-foreground" />
                  <SelectValue placeholder={t("command.brandContext")} />
                </SelectTrigger>
                <SelectContent>
                  {brands.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Button size="sm" variant="outline" className="lg:hidden" onClick={() => setShowList((v) => !v)}>
              <MessagesSquare className="mr-1.5 size-3.5" />
              {t("command.history")}
              <ChevronDown className="ml-1 size-3" />
            </Button>
          </div>
        }
      />

      {brands.length === 0 && (
        <div className="mb-3 rounded-xl border border-dashed border-border bg-card px-4 py-3 text-[12.5px]">
          {t("command.brandHint")}{" "}
          <Link to="/brands" className="font-medium text-primary hover:underline">
            {t("command.brandHintCta")}
          </Link>{" "}
          {t("command.brandHintTail")}
        </div>
      )}

      {showList && (
        <Card className="mb-3 max-h-72 overflow-hidden lg:hidden">
          <ConversationList
            conversations={conversations}
            activeId={activeId}
            loading={listLoading}
            timezone={timezone}
            onSelect={select}
            onNew={startNew}
            onRename={rename}
            onDelete={remove}
          />
        </Card>
      )}

      <div className="grid gap-3 lg:grid-cols-[270px_1fr]">
        <Card className="hidden overflow-hidden lg:block lg:h-[calc(100vh-13.5rem)]">
          <ConversationList
            conversations={conversations}
            activeId={activeId}
            loading={listLoading}
            timezone={timezone}
            onSelect={select}
            onNew={startNew}
            onRename={rename}
            onDelete={remove}
          />
        </Card>

        <Card className="flex min-h-[65vh] flex-col overflow-hidden lg:h-[calc(100vh-13.5rem)]">
          <div className="flex items-center gap-2 border-b border-border px-3.5 py-2.5">
            <Sparkles className="size-3.5 text-primary" />
            <p className="min-w-0 flex-1 truncate text-[12.5px] font-medium">
              {conversation?.title ?? t("command.newConversation")}
            </p>
            {remaining !== null && (
              <p className="hidden shrink-0 text-[11px] text-muted-foreground sm:block">
                {t("command.actionsLeft", { remaining, limit: usage.limit })}
              </p>
            )}
          </div>

          <div className="scrollbar-thin flex-1 overflow-y-auto px-3.5 py-4">
            <MessageList
              messages={messages}
              timezone={timezone}
              busyRunId={busyRunId}
              onExecute={execute}
              onCancel={cancel}
              onRecover={recover}
            />
          </div>

          {messages.length === 0 && (
            <div className="flex flex-wrap gap-1.5 border-t border-border px-3.5 py-2.5">
              {SUGGESTION_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setInput(t(key))}
                  className="rounded-full border border-border bg-card px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                >
                  {t(key)}
                </button>
              ))}
            </div>
          )}

          <CommandComposer
            value={input}
            onChange={setInput}
            onSend={send}
            busy={sending}
            disabled={!workspaceId}
            error={error}
          />
        </Card>
      </div>
    </div>
  );
}
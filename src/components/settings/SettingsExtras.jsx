import { useEffect, useState } from "react";
import { Check, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import ActivityTimeline from "@/components/activity/ActivityTimeline";
import { listActivity } from "@/lib/activity-fns";
import {
  addCustomAiProvider,
  deleteCustomAiProvider,
  deleteGoogleConnection,
  getAiSettings,
  saveGoogleConnection,
  saveProviderSettings,
} from "@/lib/ai-settings-fns";
import { listSocialConnections } from "@/lib/social-fns";
import { startProviderAuthorization } from "@/lib/provider-fns";

const APPS = [
  { id: "instagram", name: "Instagram" },
  { id: "tiktok", name: "TikTok" },
  { id: "x", name: "X" },
  { id: "youtube", name: "YouTube" },
  { id: "facebook", name: "Facebook" },
  { id: "threads", name: "Threads" },
  { id: "linkedin", name: "LinkedIn" },
  { id: "pinterest", name: "Pinterest" },
];

function Field({ label, ...props }) {
  return (
    <div className="space-y-1">
      <Label className="text-[12px]">{label}</Label>
      <Input {...props} />
    </div>
  );
}

export function ApiKeysPanel({ workspaceId }) {
  const [settings, setSettings] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [selected, setSelected] = useState("openai");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [custom, setCustom] = useState({ name: "", apiKey: "", baseUrl: "", model: "" });
  const [adding, setAdding] = useState(false);

  const load = () => getAiSettings().then((res) => {
    setSettings(res);
    setSelected(res.selected || "openai");
  });

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, []);

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const updates = Object.entries(drafts)
        .filter(([, value]) => value.apiKey || value.baseUrl || value.model)
        .map(([id, value]) => ({ id, ...value }));
      const next = await saveProviderSettings({ data: { workspace_id: workspaceId, selected, updates } });
      setSettings((current) => ({ ...current, ...next }));
      setDrafts({});
    } catch (err) {
      setError(err.message || "Could not save the API keys");
    } finally {
      setBusy(false);
    }
  };

  const add = async () => {
    setBusy(true);
    setError("");
    try {
      const next = await addCustomAiProvider({ data: { workspace_id: workspaceId, ...custom } });
      setSettings((current) => ({ ...current, ...next }));
      setCustom({ name: "", apiKey: "", baseUrl: "", model: "" });
      setAdding(false);
    } catch (err) {
      setError(err.message || "Could not add that provider");
    } finally {
      setBusy(false);
    }
  };

  const providers = settings?.providers ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">API Keys</CardTitle>
        <CardDescription>
          Keys are encrypted and belong to your account, not the rest of the team. The selected provider answers the Command Center. If OpenAI is selected and its field is empty, the server OPENAI_API_KEY is used.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {error && <p className="text-[12px] text-destructive">{error}</p>}
        <RadioGroup value={selected} onValueChange={setSelected} className="max-h-[32rem] space-y-2 overflow-y-auto pr-1">
          {providers.map((provider) => {
            const draft = drafts[provider.id] ?? {};
            const chat = provider.kind === "chat";
            return (
              <div key={provider.id} className="rounded-lg border border-border p-3">
                <div className="flex items-start gap-2">
                  {chat ? <RadioGroupItem value={provider.id} id={`ai-${provider.id}`} className="mt-1" /> : <span className="mt-1 size-4" />}
                  <div className="min-w-0 flex-1">
                    <label htmlFor={chat ? `ai-${provider.id}` : undefined} className="text-[13px] font-medium">
                      {provider.name}
                      {provider.detail ? <span className="ml-1 font-normal text-muted-foreground">{provider.detail}</span> : null}
                    </label>
                    {provider.kind === "later" && <p className="text-[11px] text-muted-foreground">Coming soon. Not connectable yet.</p>}
                    {provider.kind === "tool" && <p className="text-[11px] text-muted-foreground">Saved for this account. Not used by the Command Center.</p>}
                    {provider.auth === "url" && (
                      <Field
                        className="mt-2 h-9"
                        label="Base URL"
                        value={draft.baseUrl ?? provider.baseUrl}
                        onChange={(e) => setDrafts((current) => ({ ...current, [provider.id]: { ...draft, baseUrl: e.target.value } }))}
                      />
                    )}
                    {provider.auth === "key" && (
                      <Field
                        className="mt-2 h-9"
                        label="API key"
                        type="password"
                        autoComplete="off"
                        placeholder={provider.hasKey ? "Key saved — paste a new one to replace it" : "Paste API key"}
                        value={draft.apiKey ?? ""}
                        onChange={(e) => setDrafts((current) => ({ ...current, [provider.id]: { ...draft, apiKey: e.target.value } }))}
                      />
                    )}
                    {provider.custom && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="mt-1 h-7 px-2 text-[11px]"
                        onClick={() => deleteCustomAiProvider({ data: { id: provider.id } }).then((next) => setSettings((current) => ({ ...current, ...next })))}
                      >
                        <Trash2 className="mr-1 size-3" /> Remove
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </RadioGroup>
        {adding ? (
          <div className="space-y-2 rounded-lg border border-dashed border-border p-3">
            <Field label="Provider name" value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} />
            <Field label="API key" type="password" autoComplete="off" value={custom.apiKey} onChange={(e) => setCustom({ ...custom, apiKey: e.target.value })} />
            <Field label="Base URL" placeholder="https://api.example.com/v1" value={custom.baseUrl} onChange={(e) => setCustom({ ...custom, baseUrl: e.target.value })} />
            <Field label="Model" placeholder="optional" value={custom.model} onChange={(e) => setCustom({ ...custom, model: e.target.value })} />
            <Button type="button" size="sm" onClick={add} disabled={busy}>Add provider</Button>
          </div>
        ) : (
          <Button type="button" size="sm" variant="outline" onClick={() => setAdding(true)}>
            <Plus className="mr-1.5 size-3.5" /> Add provider
          </Button>
        )}
        <Button type="button" size="sm" onClick={save} disabled={busy || !settings}>
          {busy ? <Loader2 className="mr-1.5 size-3.5 animate-spin" /> : <Check className="mr-1.5 size-3.5" />}
          Save API keys
        </Button>
      </CardContent>
    </Card>
  );
}

export function GoogleAuthPanel({ workspaceId }) {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState({ email: "", clientId: "", clientSecret: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = () => getAiSettings().then((res) => setRows(res.google || []));
  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, []);

  const save = async () => {
    setBusy(true);
    setError("");
    try {
      const next = await saveGoogleConnection({ data: { workspace_id: workspaceId, ...form } });
      setRows(next);
      setForm({ email: "", clientId: "", clientSecret: "" });
    } catch (err) {
      setError(err.message || "Could not save Google sign-in");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Google Auth</CardTitle>
        <CardDescription>
          Each team member stores their own Google client ID, client secret, and email. These stay on your account and are not shared with other members.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {error && <p className="text-[12px] text-destructive">{error}</p>}
        {rows.map((row) => (
          <div key={row.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-[12px]">
            <div>
              <p className="font-medium">{row.email}</p>
              <p className="text-muted-foreground">{row.clientId}{row.hasSecret ? " · secret saved" : ""}</p>
            </div>
            <Button type="button" size="sm" variant="ghost" onClick={() => deleteGoogleConnection({ data: { id: row.id } }).then(setRows)}>
              <Trash2 className="size-3.5" />
            </Button>
          </div>
        ))}
        <Field label="Google email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <Field label="Client ID" value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value })} />
        <Field label="Client secret" type="password" autoComplete="off" value={form.clientSecret} onChange={(e) => setForm({ ...form, clientSecret: e.target.value })} />
        <Button type="button" size="sm" onClick={save} disabled={busy}>
          {busy && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
          Save Google account
        </Button>
      </CardContent>
    </Card>
  );
}

export function ActivityPanel({ workspaceId, timezone }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!workspaceId) return;
    listActivity({ data: { workspace_id: workspaceId, days: 30 } })
      .then(setData)
      .catch((err) => setError(err.message || "Could not load the activity feed"));
  }, [workspaceId]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Activity Feed</CardTitle>
        <CardDescription>Recent workspace actions: campaigns, drafts, sign-ins, and saved keys.</CardDescription>
      </CardHeader>
      <CardContent>
        {error && <p className="mb-2 text-[12px] text-destructive">{error}</p>}
        <div className="max-h-[32rem] overflow-y-auto">
          {data ? <ActivityTimeline events={data.events} timezone={timezone} /> : <p className="text-[12px] text-muted-foreground">Loading the feed…</p>}
        </div>
      </CardContent>
    </Card>
  );
}

export function AddAppsPanel({ workspaceId }) {
  const [connections, setConnections] = useState([]);
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!workspaceId) return;
    listSocialConnections({ data: { workspace_id: workspaceId } })
      .then((rows) => setConnections(rows || []))
      .catch(() => setConnections([]));
  }, [workspaceId]);

  const connect = async (app) => {
    setBusy(app.id);
    setError("");
    setNotice("");
    try {
      const result = await startProviderAuthorization({ data: { workspace_id: workspaceId, provider: app.id } });
      if (result?.authorization_url) {
        window.location.assign(result.authorization_url);
        return;
      }
      setNotice(result?.message || `${app.name} did not return a connect link.`);
    } catch (err) {
      setError(err.message || `Could not connect ${app.name}`);
    } finally {
      setBusy("");
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Add Apps</CardTitle>
        <CardDescription>
          Connect a social account with that platform’s sign-in. Add another platform later by extending the app list.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {error && <p className="text-[12px] text-destructive">{error}</p>}
        {notice && <p className="text-[12px] text-muted-foreground">{notice}</p>}
        {APPS.map((app) => {
          const linked = connections.filter((row) => row.provider === app.id);
          return (
            <div key={app.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
              <div>
                <p className="text-[13px] font-medium">{app.name}</p>
                <p className="text-[11px] text-muted-foreground">{linked.length ? `${linked.length} connected` : "Not connected"}</p>
              </div>
              <Button type="button" size="sm" variant="outline" disabled={busy === app.id} onClick={() => connect(app)}>
                {busy === app.id ? <Loader2 className="size-3.5 animate-spin" /> : "Connect"}
              </Button>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

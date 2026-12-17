import { createCipheriv, createDecipheriv, randomBytes, randomUUID, scryptSync } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { AI_PROVIDERS, providerById } from "@/lib/ai-providers";
import { secrets } from "@/lib/local/secrets.server";
import { entity, localDb } from "@/lib/local/store.server";

const SECRET_SALT = "postpilot-user-ai-keys";

function vaultKey() {
  const configured = secrets.get("CREDENTIAL_VAULT_KEY");
  if (configured && configured.length >= 16) return scryptSync(configured, SECRET_SALT, 32);
  mkdirSync("data", { recursive: true });
  const path = "data/ai-vault.key";
  if (!existsSync(path)) writeFileSync(path, randomBytes(32));
  const raw = readFileSync(path);
  return raw.length === 32 ? raw : scryptSync(raw, SECRET_SALT, 32);
}

function seal(value) {
  if (!value) return "";
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", vaultKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(String(value), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("hex")}.${tag.toString("hex")}.${ciphertext.toString("hex")}`;
}

function open(stored) {
  if (!stored) return "";
  const [iv, tag, data] = String(stored).split(".");
  if (!iv || !tag || !data) return "";
  try {
    const decipher = createDecipheriv("aes-256-gcm", vaultKey(), Buffer.from(iv, "hex"));
    decipher.setAuthTag(Buffer.from(tag, "hex"));
    return Buffer.concat([decipher.update(Buffer.from(data, "hex")), decipher.final()]).toString("utf8");
  } catch {
    return "";
  }
}

function rowsFor(userId, scope) {
  return localDb()
    .prepare("SELECT provider_id, secret, fields FROM user_integrations WHERE user_id = ? AND scope = ?")
    .all(userId, scope)
    .map((row) => ({ id: row.provider_id, secret: row.secret, fields: JSON.parse(row.fields || "{}") }));
}

function writeRow(userId, scope, providerId, secret, fields) {
  localDb()
    .prepare(
      `INSERT INTO user_integrations (user_id, scope, provider_id, secret, fields)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(user_id, scope, provider_id) DO UPDATE SET secret = excluded.secret, fields = excluded.fields`,
    )
    .run(userId, scope, providerId, secret ?? "", JSON.stringify(fields ?? {}));
}

function deleteRow(userId, scope, providerId) {
  localDb().prepare("DELETE FROM user_integrations WHERE user_id = ? AND scope = ? AND provider_id = ?").run(userId, scope, providerId);
}

function selectedId(userId) {
  return localDb().prepare("SELECT provider_id FROM user_ai_choice WHERE user_id = ?").get(userId)?.provider_id || "openai";
}

function choose(userId, providerId) {
  localDb()
    .prepare(
      `INSERT INTO user_ai_choice (user_id, provider_id) VALUES (?, ?)
       ON CONFLICT(user_id) DO UPDATE SET provider_id = excluded.provider_id`,
    )
    .run(userId, providerId);
}

async function note(user, workspaceId, action, detail) {
  if (!workspaceId) return;
  const labels = {
    "account.login": "Signed in",
    "ai.key_saved": "API key saved",
    "ai.provider_added": "Custom AI provider added",
    "google.auth_saved": "Google sign-in details saved",
  };
  await entity("ActivityEvent").create({
    workspace_id: workspaceId,
    type: action === "account.login" ? "account" : action.startsWith("ai.") ? "ai" : "workspace",
    description: detail ? `${labels[action] || "Workspace change"}: ${detail}` : labels[action] || "Workspace change",
    actor_id: user?.id ?? "",
    actor_email: user?.email ?? "",
    entity_type: "Settings",
    entity_id: "",
    status: "success",
    created_by_id: user?.id ?? "",
  });
}

function publicProvider(item, saved) {
  return {
    id: item.id,
    name: item.name,
    detail: item.detail || "",
    kind: item.kind,
    auth: item.auth,
    hasKey: Boolean(saved?.secret),
    baseUrl: saved?.fields?.baseUrl || item.baseURL || "",
    model: saved?.fields?.model || item.model || "",
  };
}

export function listAiSettings(userId) {
  const saved = new Map(rowsFor(userId, "ai").map((row) => [row.id, row]));
  const custom = rowsFor(userId, "custom").map((row) => ({
    id: row.id,
    name: row.fields.name || "Custom",
    detail: "Added by you",
    kind: "chat",
    auth: "key",
    hasKey: Boolean(row.secret),
    baseUrl: row.fields.baseUrl || "",
    model: row.fields.model || "",
    custom: true,
  }));
  return {
    selected: selectedId(userId),
    providers: [...AI_PROVIDERS.map((item) => publicProvider(item, saved.get(item.id))), ...custom],
  };
}

export function listGoogleAuth(userId) {
  return rowsFor(userId, "google").map((row) => ({
    id: row.id,
    email: row.fields.email || "",
    clientId: row.fields.clientId || "",
    hasSecret: Boolean(row.secret),
  }));
}

function cleanUrl(value) {
  const url = String(value || "").trim();
  if (!url) return "";
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error("Enter a full http or https address.");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") throw new Error("The address must start with http or https.");
  return parsed.toString().replace(/\/$/, "");
}

export async function saveAiSettings(user, workspaceId, input) {
  const userId = user.id;
  if (input.selected) {
    const builtin = providerById(input.selected);
    const custom = rowsFor(userId, "custom").some((row) => row.id === input.selected);
    if (builtin?.kind === "later") throw new Error("Perplexity is not available to connect yet.");
    if (builtin && builtin.kind !== "chat") throw new Error("That provider cannot run the Command Center.");
    if (!builtin && !custom) throw new Error("Choose a provider from the list.");
    choose(userId, input.selected);
  }

  for (const update of input.updates ?? []) {
    const builtin = providerById(update.id);
    const custom = rowsFor(userId, "custom").find((row) => row.id === update.id);
    if (builtin?.kind === "later") continue;
    if (!builtin && !custom) continue;
    if (update.clear) {
      deleteRow(userId, builtin ? "ai" : "custom", update.id);
      continue;
    }
    const current = (builtin ? rowsFor(userId, "ai") : rowsFor(userId, "custom")).find((row) => row.id === update.id);
    const fields = { ...(current?.fields ?? {}) };
    if (update.baseUrl != null) fields.baseUrl = update.baseUrl ? cleanUrl(update.baseUrl) : "";
    if (update.model != null) fields.model = String(update.model).slice(0, 120);
    const nextSecret = update.apiKey ? seal(update.apiKey.trim()) : current?.secret || "";
    writeRow(userId, builtin ? "ai" : "custom", update.id, nextSecret, fields);
    if (update.apiKey) await note(user, workspaceId, "ai.key_saved", builtin?.name || fields.name || "custom provider");
  }
  return listAiSettings(userId);
}

export async function addCustomProvider(user, workspaceId, input) {
  const name = String(input.name || "").trim().slice(0, 80);
  const apiKey = String(input.apiKey || "").trim();
  if (!name) throw new Error("Enter the provider name.");
  if (!apiKey) throw new Error("Paste an API key.");
  const id = `custom-${randomUUID()}`;
  writeRow(user.id, "custom", id, seal(apiKey), {
    name,
    baseUrl: cleanUrl(input.baseUrl),
    model: String(input.model || "").trim().slice(0, 120),
  });
  await note(user, workspaceId, "ai.provider_added", name);
  return listAiSettings(user.id);
}

export function removeCustomProvider(userId, providerId) {
  if (!String(providerId).startsWith("custom-")) throw new Error("Only a provider you added can be removed.");
  deleteRow(userId, "custom", providerId);
  if (selectedId(userId) === providerId) choose(userId, "openai");
  return listAiSettings(userId);
}

export async function saveGoogleAuth(user, workspaceId, input) {
  const email = String(input.email || "").trim().toLowerCase().slice(0, 160);
  const clientId = String(input.clientId || "").trim().slice(0, 300);
  const clientSecret = String(input.clientSecret || "").trim();
  if (!email.includes("@")) throw new Error("Enter the Google email address.");
  if (!clientId) throw new Error("Enter the Google client ID.");
  if (!clientSecret && !input.id) throw new Error("Enter the Google client secret.");
  const id = input.id || randomUUID();
  const current = rowsFor(user.id, "google").find((row) => row.id === id);
  writeRow(user.id, "google", id, clientSecret ? seal(clientSecret) : current?.secret || "", { email, clientId });
  await note(user, workspaceId, "google.auth_saved", email);
  return listGoogleAuth(user.id);
}

export function removeGoogleAuth(userId, id) {
  deleteRow(userId, "google", id);
  return listGoogleAuth(userId);
}

function connectionFrom(row, fallback) {
  const fields = row?.fields ?? {};
  return {
    id: row?.id || fallback.id,
    name: fields.name || fallback.name,
    protocol: fallback.protocol || "openai",
    baseURL: (fields.baseUrl || fallback.baseURL || "").replace(/\/$/, ""),
    model: fields.model || fallback.model || "",
    apiKey: open(row?.secret || ""),
    header: fallback.header || "bearer",
    auth: fallback.auth || "key",
  };
}

export function resolveChatConnection(userId) {
  const selected = userId ? selectedId(userId) : "openai";
  const builtin = providerById(selected);
  if (builtin?.kind === "chat") {
    const saved = userId ? rowsFor(userId, "ai").find((row) => row.id === selected) : null;
    const connection = connectionFrom(saved, builtin);
    if (selected === "openai" && !connection.apiKey) {
      connection.apiKey = secrets.get("OPENAI_API_KEY") || "";
      connection.baseURL = (secrets.get("OPENAI_BASE_URL") || connection.baseURL).replace(/\/$/, "");
      connection.model = secrets.get("OPENAI_MODEL") || connection.model;
    }
    if (connection.auth === "key" && !connection.apiKey) {
      return { ok: false, message: `Add a ${connection.name} API key in Settings → API Keys.` };
    }
    return { ok: true, ...connection };
  }
  const custom = userId ? rowsFor(userId, "custom").find((row) => row.id === selected) : null;
  if (custom) {
    const connection = connectionFrom(custom, { name: custom.fields.name, protocol: "openai", auth: "key" });
    if (!connection.apiKey || !connection.baseURL) {
      return { ok: false, message: `Finish the API key and address for ${connection.name} in Settings → API Keys.` };
    }
    return { ok: true, ...connection };
  }
  const envKey = secrets.get("OPENAI_API_KEY") || "";
  if (!envKey) return { ok: false, message: "Add an API key in Settings → API Keys." };
  return {
    ok: true,
    id: "openai",
    name: "OpenAI",
    protocol: "openai",
    baseURL: (secrets.get("OPENAI_BASE_URL") || "https://api.openai.com/v1").replace(/\/$/, ""),
    model: secrets.get("OPENAI_MODEL") || "gpt-4o-mini",
    apiKey: envKey,
    header: "bearer",
    auth: "key",
  };
}

function parseModelText(text, json) {
  const raw = String(text || "").trim();
  if (!json) return raw;
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/);
  try {
    return JSON.parse(fenced ? fenced[1] : raw);
  } catch {
    return {};
  }
}

export async function completeChat(userId, { prompt, json }) {
  const connection = resolveChatConnection(userId);
  if (!connection.ok) throw new Error(connection.message);
  const base = connection.baseURL.endsWith("/v1") || connection.baseURL.includes("/openai")
    ? connection.baseURL
    : `${connection.baseURL}/v1`;

  if (connection.protocol === "anthropic") {
    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": connection.apiKey,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        model: connection.model,
        max_tokens: 4096,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error?.message || `${connection.name} did not answer.`);
    const text = (body.content || []).map((part) => part.text || "").join("");
    return parseModelText(text, json);
  }

  const headers = { Authorization: `Bearer ${connection.apiKey}`, "Content-Type": "application/json" };
  if (connection.header === "api-key") headers["api-key"] = connection.apiKey;
  const response = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: connection.model,
      messages: [{ role: "user", content: prompt }],
      response_format: json && connection.id !== "ollama" ? { type: "json_object" } : undefined,
    }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error?.message || `${connection.name} did not answer.`);
  const content = body.choices?.[0]?.message?.content ?? "";
  const text = Array.isArray(content) ? content.map((part) => part.text || part).join("") : content;
  return parseModelText(text, json);
}

export async function recordLogin(user) {
  const memberships = await entity("WorkspaceMembership").filter({ user_id: user.id, status: "active" }, { limit: 1 });
  const workspaceId = memberships[0]?.workspace_id;
  await note(user, workspaceId, "account.login", user.email);
}

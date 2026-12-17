import { secrets } from "@/lib/local/secrets.server";
import {
  accountByReset,
  clearOtp,
  closeSession,
  createAccount,
  entity,
  findAccount,
  openSession,
  passwordOk,
  setOtp,
  setPassword,
  setResetToken,
  updateProfile,
  userForToken,
} from "@/lib/local/store.server";

const ENTITIES = [
  "ActivityEvent",
  "AiConversation",
  "AiMessage",
  "AiRun",
  "AuditLog",
  "Brand",
  "Campaign",
  "ContactMessage",
  "ContentCategory",
  "ContentIdea",
  "ContentItem",
  "CredentialSecret",
  "DeletionRequest",
  "MediaAsset",
  "MediaFolder",
  "Notification",
  "OAuthState",
  "PublishingAttempt",
  "PublishingJob",
  "QuotaCounter",
  "RateLimitCounter",
  "ResearchFinding",
  "ResearchProject",
  "SchedulerRun",
  "SocialConnection",
  "StorageReservation",
  "UsageRecord",
  "User",
  "Workspace",
  "WorkspaceMembership",
];

function entities() {
  return Object.fromEntries(ENTITIES.map((name) => [name, entity(name)]));
}

async function invokeLLM({ prompt, response_json_schema }) {
  const key = secrets.get("OPENAI_API_KEY");
  if (!key) {
    return response_json_schema ? {} : "Set OPENAI_API_KEY in .env to enable AI.";
  }
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: secrets.get("OPENAI_MODEL") || "gpt-4o-mini",
      messages: [{ role: "user", content: prompt }],
      response_format: response_json_schema ? { type: "json_object" } : undefined,
    }),
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error?.message || "AI request failed");
  const text = body.choices?.[0]?.message?.content ?? "";
  if (!response_json_schema) return text;
  try {
    return JSON.parse(text);
  } catch {
    return {};
  }
}

function buildClient(user) {
  const client = {
    entities: entities(),
    auth: {
      async me() {
        if (!user) {
          const error = new Error("Unauthorized");
          error.status = 401;
          throw error;
        }
        return user;
      },
    },
    integrations: { Core: { InvokeLLM: invokeLLM } },
    aiGateway: {
      connection() {
        return {
          baseURL: secrets.get("OPENAI_BASE_URL") || "https://api.openai.com/v1",
          token: secrets.get("OPENAI_API_KEY") || "",
          headers: {},
        };
      },
    },
  };
  client.asServiceRole = client;
  return client;
}

export function createClientFromRequest(request) {
  const header = request?.headers?.get?.("authorization") || request?.headers?.get?.("Authorization") || "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  return buildClient(userForToken(token));
}

export function registerUser(email, password) {
  if (findAccount(email)) {
    const error = new Error("An account with that email already exists");
    error.status = 400;
    throw error;
  }
  const created = createAccount(email, password, { role: "user", full_name: "" });
  return { dev_code: created.otp };
}

export function verifyUser(email, otpCode) {
  const row = findAccount(email);
  if (!row || row.otp !== String(otpCode)) {
    const error = new Error("Invalid verification code");
    error.status = 400;
    throw error;
  }
  clearOtp(email);
  return { access_token: openSession(row.id) };
}

export function loginUser(email, password) {
  const row = findAccount(email);
  if (!row || !passwordOk(row, password)) {
    const error = new Error("Invalid email or password");
    error.status = 401;
    throw error;
  }
  if (row.otp) {
    const error = new Error("Verify the code from registration first");
    error.status = 400;
    throw error;
  }
  return { access_token: openSession(row.id) };
}

export function resendCode(email) {
  const row = findAccount(email);
  if (!row) return {};
  const otp = String(Math.floor(100000 + Math.random() * 900000));
  setOtp(email, otp);
  return { dev_code: otp };
}

export function requestReset(email) {
  const row = findAccount(email);
  if (!row) return {};
  const token = crypto.randomUUID();
  setResetToken(email, token);
  return { dev_reset_token: token };
}

export function resetPassword(resetToken, newPassword) {
  const row = accountByReset(resetToken);
  if (!row) {
    const error = new Error("Reset link is invalid");
    error.status = 400;
    throw error;
  }
  setPassword(row.email, newPassword);
  return { access_token: openSession(row.id) };
}

export function updateMe(token, patch) {
  const user = userForToken(token);
  if (!user) {
    const error = new Error("Unauthorized");
    error.status = 401;
    throw error;
  }
  return updateProfile(user.id, patch);
}

export function logoutToken(token) {
  closeSession(token);
}

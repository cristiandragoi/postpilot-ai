import { secrets } from "@/lib/local/secrets.server";
import { all, clip, newRef } from "@/lib/workspace.server";

/**
 * Credential vault.
 *
 * Design constraints, all enforced here:
 *  - The encryption key never lives in the database: it is read from the app's
 *    platform secrets (`CREDENTIAL_VAULT_KEY`, plus an optional `CREDENTIAL_VAULT_KEYS`
 *    ring for rotation). No key is hardcoded, generated or committed.
 *  - Encryption is AES-256-GCM through the platform's Web Crypto implementation.
 *    No custom cryptography.
 *  - Every ciphertext is bound to its workspace and provider through additional
 *    authenticated data, so a row copied to another tenant or another provider fails
 *    to decrypt instead of leaking.
 *  - Plaintext only ever exists in memory inside a server call. It is never logged,
 *    never returned to the browser, and never written outside `ciphertext`.
 *  - If no key is configured, every operation refuses with `vault_not_configured`.
 *    There is no plaintext fallback and no "temporary" unencrypted mode.
 */

const CURRENT_KEY = "CREDENTIAL_VAULT_KEY";
const KEY_RING = "CREDENTIAL_VAULT_KEYS";
const ALGORITHM = "AES-256-GCM";
const IV_BYTES = 12;
const KEY_BYTES = 32;

/**
 * Two authenticated-data layouts exist:
 *  1 — legacy: workspace + provider (what was written before the account binding landed)
 *  2 — current: workspace + provider + account
 * A v1 ciphertext can only be opened under v1, and only for the account it names, which
 * is why the migration below never widens a binding: it reads once under v1 and reseals
 * under v2 for the same account.
 */
const AAD_VERSION = 2;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const toBase64 = (bytes) => {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
};

const fromBase64 = (value) => {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
};

const randomBytes = (length) => {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return bytes;
};

export const randomToken = (length = 32) => toBase64(randomBytes(length)).replace(/[^A-Za-z0-9]/g, "");

/**
 * The key ring, resolved from platform secrets. `versions` maps a key version to its
 * raw bytes; `current` is the version new ciphertext is written with, so an operator
 * can rotate by adding a higher version and keep reading older entries.
 */
export function readKeyRing() {
  const ring = secrets.get(KEY_RING);
  const single = secrets.get(CURRENT_KEY);
  const versions = {};
  let invalid = false;

  if (ring) {
    try {
      const parsed = JSON.parse(ring);
      for (const [version, value] of Object.entries(parsed ?? {})) {
        const bytes = fromBase64(String(value));
        if (bytes.length !== KEY_BYTES) invalid = true;
        else versions[Number(version)] = bytes;
      }
    } catch {
      invalid = true;
    }
  } else if (single) {
    const bytes = fromBase64(String(single).trim());
    if (bytes.length !== KEY_BYTES) invalid = true;
    else versions[1] = bytes;
  }

  const available = Object.keys(versions).map(Number).filter((v) => Number.isFinite(v));
  const current = available.length ? Math.max(...available) : 0;

  if (!available.length) {
    return {
      configured: false,
      code: invalid ? "vault_key_invalid" : "vault_not_configured",
      current: 0,
      versions: [],
      reason: invalid
        ? `The configured vault key is not a ${KEY_BYTES}-byte base64 value.`
        : "No encryption key is configured, so no credential can be stored or read.",
    };
  }
  return { configured: true, code: "ok", current, versions: available, keys: versions, reason: "" };
}

/** Browser-safe vault status. Contains no key material. */
export function vaultStatus() {
  const ring = readKeyRing();
  return {
    configured: ring.configured,
    code: ring.code,
    keyVersion: ring.current,
    keyVersions: ring.versions,
    reason: ring.reason,
  };
}

const importKey = (bytes) => crypto.subtle.importKey("raw", bytes, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);

// The binding covers the connection as well as the workspace and provider, so a
// ciphertext copied from one social account to another inside the same workspace fails
// to open instead of silently resolving to the wrong account.
const additionalData = (workspaceId, provider, connectionId, version) =>
  encoder.encode(`${workspaceId}|${provider}|${connectionId}|v${version}`);

// Only ever used to read a row sealed before the account binding existed.
const legacyAdditionalData = (workspaceId, provider, version) =>
  encoder.encode(`${workspaceId}|${provider}|v${version}`);

const fingerprintOf = async (value) => {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(String(value)));
  return toBase64(new Uint8Array(digest)).slice(0, 16);
};

/**
 * Encrypts a credential payload for one workspace and provider.
 * Returns `{ ok: true, entry }` where `entry` is safe to persist, or a typed refusal.
 */
export async function sealCredential({ workspaceId, provider, connectionId, payload, keyRing }) {
  const ring = keyRing ?? readKeyRing();
  if (!ring.configured) return { ok: false, code: ring.code, message: ring.reason };
  if (!workspaceId || !provider || !connectionId) {
    return { ok: false, code: "vault_binding_missing", message: "A credential must be bound to a workspace, provider and account." };
  }

  const version = ring.current;
  const iv = randomBytes(IV_BYTES);
  const key = await importKey(ring.keys[version]);
  const plaintext = encoder.encode(JSON.stringify(payload ?? {}));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: additionalData(workspaceId, provider, connectionId, version) },
    key,
    plaintext,
  );

  return {
    ok: true,
    entry: {
      algorithm: ALGORITHM,
      key_version: version,
      aad_version: AAD_VERSION,
      iv: toBase64(iv),
      ciphertext: toBase64(new Uint8Array(ciphertext)),
      fingerprint: await fingerprintOf(payload?.access_token ?? ""),
      has_refresh_token: !!payload?.refresh_token,
    },
  };
}

/**
 * Decrypts one stored entry. The workspace and provider are authenticated, so an
 * entry moved between tenants or providers cannot be opened.
 */
export async function openCredential({ entry, workspaceId, provider, connectionId, keyRing }) {
  const ring = keyRing ?? readKeyRing();
  if (!ring.configured) return { ok: false, code: ring.code, message: ring.reason };
  if (!entry?.ciphertext || !entry?.iv) {
    return { ok: false, code: "vault_entry_malformed", message: "The stored credential is incomplete." };
  }
  if (entry.workspace_id !== workspaceId || entry.provider !== provider) {
    return { ok: false, code: "vault_binding_mismatch", message: "The stored credential belongs to another workspace or provider." };
  }
  if (entry.connection_id !== connectionId) {
    return { ok: false, code: "vault_binding_mismatch", message: "The stored credential belongs to another social account." };
  }
  if (entry.revoked_at) {
    return { ok: false, code: "vault_revoked", message: "This credential was revoked and must be reconnected." };
  }
  if (entry.expires_at && new Date(entry.expires_at).getTime() <= Date.now()) {
    return { ok: false, code: "vault_expired", message: "The stored credential expired." };
  }

  const version = Number(entry.key_version ?? 1);
  const keyBytes = ring.keys[version];
  if (!keyBytes) {
    return { ok: false, code: "vault_key_missing", message: `The key version ${version} needed to read this credential is not configured.` };
  }

  const key = await importKey(keyBytes);
  const attempt = async (aad) => {
    try {
      const plaintext = await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: fromBase64(entry.iv), additionalData: aad },
        key,
        fromBase64(entry.ciphertext),
      );
      return JSON.parse(decoder.decode(plaintext));
    } catch {
      // A failed authentication tag is a refusal, never a decrypt dump.
      return null;
    }
  };

  const current = await attempt(additionalData(workspaceId, provider, connectionId, version));
  if (current) {
    return { ok: true, payload: current, keyVersion: version, aadVersion: AAD_VERSION, legacy: false };
  }

  // Legacy fallback: only for a row that predates the account binding, only for the
  // account id it is filed under, and never for an unfiled row — an entry with no
  // account cannot be proven to belong to this connection, so it needs reauthorization.
  const legacyRow = Number(entry.aad_version ?? 1) < AAD_VERSION;
  if (legacyRow && !entry.connection_id) {
    return {
      ok: false,
      code: "vault_legacy_ambiguous",
      message: "This stored credential is not filed under an account, so it cannot be attributed safely. Reconnect the account.",
    };
  }
  if (legacyRow) {
    const legacy = await attempt(legacyAdditionalData(workspaceId, provider, version));
    if (legacy) {
      return { ok: true, payload: legacy, keyVersion: version, aadVersion: 1, legacy: true };
    }
  }

  return { ok: false, code: "vault_decrypt_failed", message: "The stored credential could not be decrypted." };
}

/**
 * Rewrites a legacy entry under the current account binding. The plaintext is never
 * returned to a caller, logged or written anywhere except as fresh ciphertext, and the
 * update only applies while the row still holds the exact ciphertext that was opened.
 */
export async function resealCredential(db, { entry, payload, workspaceId, provider, connectionId, keyRing }) {
  const sealed = await sealCredential({ workspaceId, provider, connectionId, payload, keyRing });
  if (!sealed.ok) return sealed;
  const updated = await db.entities.CredentialSecret.updateMany(
    { id: entry.id, iv: entry.iv },
    {
      $set: {
        ...sealed.entry,
        rotation_due_at: new Date(Date.now() + 30 * 86400000).toISOString(),
      },
    },
  );
  return { ok: true, migrated: !!updated?.updated, keyVersion: sealed.entry.key_version };
}

/** Persists a sealed credential. The plaintext never reaches this function. */
export async function storeCredential(db, { workspaceId, connectionId, provider, token, refreshToken, expiresAt, pageId, now = new Date() }) {
  const sealed = await sealCredential({
    workspaceId,
    provider,
    connectionId,
    payload: {
      access_token: token,
      refresh_token: refreshToken ?? "",
      // Meta: the Page a Page credential belongs to, so the credential can be re-derived
      // from the stored long-lived user token without guessing which Page it came from.
      page_id: pageId ?? "",
      obtained_at: now.toISOString(),
    },
  });
  if (!sealed.ok) return sealed;

  const row = await db.entities.CredentialSecret.create({
    workspace_id: workspaceId,
    connection_id: connectionId,
    provider,
    ...sealed.entry,
    expires_at: expiresAt ?? "",
    issued_at: now.toISOString(),
    rotation_due_at: new Date(now.getTime() + 30 * 86400000).toISOString(),
  });
  return { ok: true, id: row.id, keyVersion: sealed.entry.key_version, fingerprint: sealed.entry.fingerprint };
}

/**
 * Loads and decrypts the newest live credential for a connection. A revoked or
 * expired entry refuses; nothing is refreshed implicitly here.
 */
export async function loadCredential(db, { workspaceId, connectionId, provider, expectedAccountId = "", keyRing }) {
  // Without a key nothing can be decrypted, so the refusal names the real cause.
  const ring = keyRing ?? readKeyRing();
  if (!ring.configured) return { ok: false, code: ring.code, message: ring.reason };

  const rows = await all(
    db.entities.CredentialSecret,
    { workspace_id: workspaceId, connection_id: connectionId, provider },
    { sort: "-created_date", limit: 5 },
  );
  const entry = rows.find((row) => !row.revoked_at) ?? null;
  if (!entry) return { ok: false, code: "vault_entry_missing", message: "No stored credential exists for this account." };

  const opened = await openCredential({ entry, workspaceId, provider, connectionId, keyRing: ring });
  if (!opened.ok) return opened;

  if (opened.legacy) {
    // Ownership is proven before anything is rewritten: a legacy row that names a
    // different account than the connection it was found under is ambiguous, and is left
    // alone so a human reconnects it instead of the vault guessing.
    const sealedAccount = String(opened.payload?.page_id ?? opened.payload?.account_id ?? "");
    if (expectedAccountId && sealedAccount && sealedAccount !== String(expectedAccountId)) {
      return {
        ok: false,
        code: "vault_legacy_ambiguous",
        message: "This stored credential names a different account than the connection it belongs to. Reconnect the account.",
      };
    }
    await resealCredential(db, { entry, payload: opened.payload, workspaceId, provider, connectionId, keyRing: ring });
  }

  return {
    ok: true,
    token: opened.payload?.access_token ?? "",
    refreshToken: opened.payload?.refresh_token ?? "",
    pageId: opened.payload?.page_id ?? "",
    expiresAt: entry.expires_at ?? "",
    keyVersion: opened.keyVersion,
    migrated: !!opened.legacy,
  };
}

export async function revokeCredential(db, { workspaceId, connectionId, now = new Date() }) {
  // An absent field reads as null here and `$exists: false` never matches, so a
  // revocation keyed on that would silently revoke nothing and leave a live token
  // sealed in the vault. Both unset forms are matched explicitly.
  const revoked = await db.entities.CredentialSecret.updateMany(
    {
      workspace_id: workspaceId,
      connection_id: connectionId,
      $or: [{ revoked_at: "" }, { revoked_at: null }],
    },
    { $set: { revoked_at: now.toISOString() } },
  );
  return { revoked: revoked?.updated ?? 0 };
}

/** Audit-safe description of a vault entry: never the ciphertext, never the token. */
export const describeSecret = (entry) => ({
  id: entry?.id ?? "",
  provider: entry?.provider ?? "",
  keyVersion: entry?.key_version ?? 0,
  fingerprint: entry?.fingerprint ?? "",
  hasRefreshToken: !!entry?.has_refresh_token,
  expiresAt: entry?.expires_at ?? "",
  revoked: !!entry?.revoked_at,
});

/** Kept for callers that only need a correlation id in an error message. */
export const vaultRef = () => clip(newRef(), 40);
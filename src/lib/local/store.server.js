import { mkdirSync } from "node:fs";
import { randomUUID, scryptSync, timingSafeEqual, randomBytes } from "node:crypto";
import { DatabaseSync } from "node:sqlite";

let database;

function db() {
  if (database) return database;
  mkdirSync("data", { recursive: true });
  database = new DatabaseSync("data/postpilot.sqlite");
  database.exec(`
    CREATE TABLE IF NOT EXISTS records (
      entity TEXT NOT NULL,
      id TEXT NOT NULL,
      json TEXT NOT NULL,
      created_date TEXT NOT NULL,
      PRIMARY KEY (entity, id)
    );
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      otp TEXT,
      reset_token TEXT,
      profile TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_date TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS user_integrations (
      user_id TEXT NOT NULL,
      scope TEXT NOT NULL,
      provider_id TEXT NOT NULL,
      secret TEXT,
      fields TEXT NOT NULL,
      PRIMARY KEY (user_id, scope, provider_id)
    );
    CREATE TABLE IF NOT EXISTS user_ai_choice (
      user_id TEXT PRIMARY KEY,
      provider_id TEXT NOT NULL
    );
  `);
  return database;
}

export function localDb() {
  return db();
}

function hashPassword(password, salt = randomBytes(16).toString("hex")) {
  const hash = scryptSync(password, salt, 32).toString("hex");
  return `${salt}:${hash}`;
}

function checkPassword(password, stored) {
  const [salt, hash] = String(stored).split(":");
  if (!salt || !hash) return false;
  const next = scryptSync(password, salt, 32);
  const prev = Buffer.from(hash, "hex");
  return next.length === prev.length && timingSafeEqual(next, prev);
}

function rows(entity) {
  return db()
    .prepare("SELECT json FROM records WHERE entity = ?")
    .all(entity)
    .map((row) => JSON.parse(row.json));
}

function write(entity, record) {
  db()
    .prepare(
      "INSERT INTO records (entity, id, json, created_date) VALUES (?, ?, ?, ?) ON CONFLICT(entity, id) DO UPDATE SET json = excluded.json",
    )
    .run(entity, record.id, JSON.stringify(record), record.created_date);
}

function matchValue(actual, expected) {
  if (expected && typeof expected === "object" && !Array.isArray(expected)) {
    if ("$in" in expected) {
      const list = expected.$in;
      if (Array.isArray(actual)) return actual.some((item) => list.includes(item));
      return list.includes(actual);
    }
    if ("$regex" in expected) return new RegExp(String(expected.$regex), "i").test(String(actual ?? ""));
    if ("$gte" in expected || "$lte" in expected) {
      const value = String(actual ?? "");
      if ("$gte" in expected && value < String(expected.$gte)) return false;
      if ("$lte" in expected && value > String(expected.$lte)) return false;
      return true;
    }
    return false;
  }
  if (expected == null) return actual == null || actual === "";
  return actual === expected;
}

function matches(record, query) {
  const clauses = query?.$or;
  const rest = { ...query };
  delete rest.$or;
  const keys = Object.keys(rest);
  const and = keys.every((key) => matchValue(record[key], rest[key]));
  if (!and) return false;
  if (!Array.isArray(clauses) || clauses.length === 0) return true;
  return clauses.some((clause) => matches(record, clause));
}

function applyPatch(record, patch) {
  const next = { ...record, updated_date: new Date().toISOString() };
  const set = patch.$set ?? (patch.$inc ? {} : patch);
  for (const [key, value] of Object.entries(set)) {
    if (key.startsWith("$")) continue;
    next[key] = value;
  }
  if (patch.$inc) {
    for (const [key, value] of Object.entries(patch.$inc)) {
      next[key] = Number(next[key] ?? 0) + Number(value);
    }
  }
  return next;
}

export function entity(name) {
  return {
    async filter(query = {}, options = {}) {
      let list = rows(name).filter((record) => matches(record, query ?? {}));
      const sort = options.sort;
      if (typeof sort === "string" && sort.length > 0) {
        const desc = sort.startsWith("-");
        const field = desc ? sort.slice(1) : sort;
        list.sort((a, b) => String(a[field] ?? "").localeCompare(String(b[field] ?? "")));
        if (desc) list.reverse();
      }
      const limit = Number(options.limit ?? 500);
      return list.slice(0, limit);
    },
    async get(id) {
      const found = rows(name).find((record) => record.id === id);
      if (!found) {
        const error = new Error(`${name} not found`);
        error.status = 404;
        throw error;
      }
      return found;
    },
    async create(data) {
      const now = new Date().toISOString();
      const record = { ...data, id: data.id || randomUUID(), created_date: data.created_date || now, updated_date: now };
      write(name, record);
      return record;
    },
    async update(id, data) {
      const current = await this.get(id);
      const next = applyPatch(current, data);
      write(name, next);
      return next;
    },
    async updateMany(query, patch) {
      const list = await this.filter(query, { limit: 5000 });
      for (const record of list) write(name, applyPatch(record, patch));
      return { updated: list.length };
    },
    async delete(id) {
      db().prepare("DELETE FROM records WHERE entity = ? AND id = ?").run(name, id);
      return { deleted: true };
    },
    async deleteMany(query) {
      const list = await this.filter(query, { limit: 5000 });
      for (const record of list) await this.delete(record.id);
      return { deleted: list.length };
    },
    async count(query = {}) {
      return (await this.filter(query, { limit: 100000 })).length;
    },
  };
}

export function createAccount(email, password, profile) {
  const id = randomUUID();
  const otp = String(Math.floor(100000 + Math.random() * 900000));
  db()
    .prepare("INSERT INTO accounts (id, email, password_hash, otp, reset_token, profile) VALUES (?, ?, ?, ?, ?, ?)")
    .run(id, email.toLowerCase(), hashPassword(password), otp, null, JSON.stringify({ ...profile, id, email }));
  return { id, otp };
}

export function ensureGoogleAccount(email, fullName) {
  const existing = findAccount(email);
  if (existing) {
    clearOtp(email);
    return existing.id;
  }
  const id = randomUUID();
  db()
    .prepare("INSERT INTO accounts (id, email, password_hash, otp, reset_token, profile) VALUES (?, ?, ?, ?, ?, ?)")
    .run(
      id,
      email.toLowerCase(),
      hashPassword(randomBytes(24).toString("hex")),
      null,
      null,
      JSON.stringify({ id, email, role: "user", full_name: fullName || "" }),
    );
  return id;
}

export function findAccount(email) {
  return db().prepare("SELECT * FROM accounts WHERE email = ?").get(email.toLowerCase()) ?? null;
}

export function accountById(id) {
  return db().prepare("SELECT * FROM accounts WHERE id = ?").get(id) ?? null;
}

export function publicProfile(row) {
  const profile = JSON.parse(row.profile);
  return { ...profile, id: row.id, email: row.email };
}

export function setOtp(email, otp) {
  db().prepare("UPDATE accounts SET otp = ? WHERE email = ?").run(otp, email.toLowerCase());
}

export function clearOtp(email) {
  db().prepare("UPDATE accounts SET otp = NULL WHERE email = ?").run(email.toLowerCase());
}

export function passwordOk(row, password) {
  return checkPassword(password, row.password_hash);
}

export function setPassword(email, password) {
  db().prepare("UPDATE accounts SET password_hash = ?, reset_token = NULL WHERE email = ?").run(hashPassword(password), email.toLowerCase());
}

export function setResetToken(email, token) {
  db().prepare("UPDATE accounts SET reset_token = ? WHERE email = ?").run(token, email.toLowerCase());
}

export function accountByReset(token) {
  return db().prepare("SELECT * FROM accounts WHERE reset_token = ?").get(token) ?? null;
}

export function updateProfile(id, patch) {
  const row = accountById(id);
  if (!row) return null;
  const profile = { ...JSON.parse(row.profile), ...patch, id: row.id, email: row.email };
  db().prepare("UPDATE accounts SET profile = ? WHERE id = ?").run(JSON.stringify(profile), id);
  return publicProfile({ ...row, profile: JSON.stringify(profile) });
}

export function openSession(userId) {
  const token = randomBytes(24).toString("hex");
  db().prepare("INSERT INTO sessions (token, user_id, created_date) VALUES (?, ?, ?)").run(token, userId, new Date().toISOString());
  return token;
}

export function userForToken(token) {
  if (!token) return null;
  const session = db().prepare("SELECT user_id FROM sessions WHERE token = ?").get(token);
  if (!session) return null;
  const row = accountById(session.user_id);
  return row ? publicProfile(row) : null;
}

export function closeSession(token) {
  if (token) db().prepare("DELETE FROM sessions WHERE token = ?").run(token);
}

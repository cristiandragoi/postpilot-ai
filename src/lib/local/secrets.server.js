import { existsSync, readFileSync } from "node:fs";

const fileEnv = new Map();

function loadFile() {
  if (fileEnv.size > 0 || !existsSync(".env")) return;
  const text = readFileSync(".env", "utf8");
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const index = trimmed.indexOf("=");
    const name = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    fileEnv.set(name, value);
  }
}

export function googleConfigured() {
  const id = secrets.get("GOOGLE_CLIENT_ID");
  const secret = secrets.get("GOOGLE_CLIENT_SECRET");
  if (!id || !secret) return false;
  if (id.startsWith("your-") || secret.startsWith("your-")) return false;
  return true;
}

export const secrets = {
  get(name) {
    if (!name) return null;
    loadFile();
    const value = process.env[name] ?? fileEnv.get(name);
    if (value == null || value === "") return null;
    return String(value);
  },
};

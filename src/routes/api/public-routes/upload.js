import { mkdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createFileRoute } from "@tanstack/react-router";
import { userForToken } from "@/lib/local/store.server";

export const Route = createFileRoute("/api/public-routes/upload")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const header = request.headers.get("authorization") || "";
        const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
        if (!userForToken(token)) return Response.json({ error: "Unauthorized" }, { status: 401 });
        const form = await request.formData();
        const file = form.get("file");
        if (!file || typeof file === "string") return Response.json({ error: "Missing file" }, { status: 400 });
        const bytes = Buffer.from(await file.arrayBuffer());
        const safeName = String(file.name || "upload").replace(/[^a-zA-Z0-9._-]/g, "_");
        const id = randomUUID();
        mkdirSync("data/uploads", { recursive: true });
        writeFileSync(`data/uploads/${id}-${safeName}`, bytes);
        return Response.json({ file_uri: `/uploads/${id}-${safeName}` });
      },
    },
  },
});

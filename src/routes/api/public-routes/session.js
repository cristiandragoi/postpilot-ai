import { createFileRoute } from "@tanstack/react-router";
import {
  loginUser,
  logoutToken,
  registerUser,
  requestReset,
  resendCode,
  resetPassword,
  updateMe,
  verifyUser,
} from "@/lib/local/client.server";
import { userForToken } from "@/lib/local/store.server";

function tokenOf(request) {
  const header = request.headers.get("authorization") || "";
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
}

export const Route = createFileRoute("/api/public-routes/session")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const body = await request.json().catch(() => ({}));
        try {
          if (body.action === "register") return Response.json(registerUser(body.email, body.password));
          if (body.action === "verify") return Response.json(verifyUser(body.email, body.otpCode));
          if (body.action === "login") return Response.json(loginUser(body.email, body.password));
          if (body.action === "resend") return Response.json(resendCode(body.email));
          if (body.action === "reset-request") return Response.json(requestReset(body.email));
          if (body.action === "reset") return Response.json(resetPassword(body.resetToken, body.newPassword));
          if (body.action === "logout") {
            logoutToken(tokenOf(request));
            return Response.json({ ok: true });
          }
          if (body.action === "me") {
            const user = userForToken(tokenOf(request));
            if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
            return Response.json({ user });
          }
          if (body.action === "update") {
            const user = updateMe(tokenOf(request), body.patch ?? {});
            return Response.json({ user });
          }
          return Response.json({ error: "Unknown action" }, { status: 400 });
        } catch (error) {
          return Response.json({ error: error.message || "Request failed" }, { status: error.status || 400 });
        }
      },
    },
  },
});

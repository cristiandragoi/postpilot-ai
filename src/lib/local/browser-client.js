const TOKEN_KEY = "postpilot_access_token";

export function getAccessToken() {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setAccessToken(token) {
  window.localStorage.setItem(TOKEN_KEY, token);
}

async function post(body) {
  const token = getAccessToken();
  const response = await fetch("/api/public-routes/session", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(result.error || "Request failed");
    error.status = response.status;
    throw error;
  }
  return result;
}

export function createBrowserClient() {
  return {
    auth: {
      hasToken() {
        return Boolean(getAccessToken());
      },
      setToken(token) {
        setAccessToken(token);
      },
      async me() {
        const result = await post({ action: "me" });
        return result.user;
      },
      async register(input) {
        return post({ action: "register", email: input.email, password: input.password });
      },
      async verifyOtp(input) {
        return post({ action: "verify", email: input.email, otpCode: input.otpCode });
      },
      async resendOtp(email) {
        return post({ action: "resend", email });
      },
      async resetPasswordRequest(email) {
        return post({ action: "reset-request", email });
      },
      async resetPassword(input) {
        return post({ action: "reset", resetToken: input.resetToken, newPassword: input.newPassword });
      },
      async updateMe(patch) {
        return post({ action: "update", patch });
      },
      logout() {
        const token = getAccessToken();
        window.localStorage.removeItem(TOKEN_KEY);
        if (token) void post({ action: "logout" });
        window.location.href = "/";
      },
      redirectToLogin(returnTo) {
        const url = new URL("/login", window.location.origin);
        if (returnTo) url.searchParams.set("returnTo", returnTo);
        window.location.href = url.toString();
      },
      loginWithProvider() {
        throw new Error("Social sign-in is not set up in the local app. Use email and password.");
      },
    },
    integrations: {
      Core: {
        async UploadPrivateFile({ file }) {
          const body = new FormData();
          body.append("file", file);
          const token = getAccessToken();
          const response = await fetch("/api/public-routes/upload", {
            method: "POST",
            headers: token ? { Authorization: `Bearer ${token}` } : {},
            body,
          });
          const result = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(result.error || "Upload failed");
          return { file_uri: result.file_uri };
        },
      },
    },
    mcp: {
      async getConsentInfo() {
        return { app_name: "PostPilot", scopes: [] };
      },
      async respondToConsent() {
        return { ok: true };
      },
    },
  };
}

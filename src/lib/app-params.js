import { getAccessToken } from "@/lib/local/browser-client";

const isBrowser = typeof window !== "undefined";

const isClearAccessTokenRequested = () =>
  isBrowser && new URLSearchParams(window.location.search).get("clear_access_token") === "true";

const clearStoredAccessToken = () => {
  window.localStorage.removeItem("postpilot_access_token");
  window.localStorage.removeItem("token");
};

export function getAppParams() {
  if (isClearAccessTokenRequested()) clearStoredAccessToken();
  return {
    appId: "local",
    token: isBrowser ? getAccessToken() : null,
    functionsVersion: null,
    appBaseUrl: "",
  };
}

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { getWorkspaceContext } from "@/lib/server-fns";

const WorkspaceContext = createContext(null);

// One request per page load, even if two mounts race (StrictMode, fast navigation).
let inflight = null;
function fetchContext() {
  if (!inflight) {
    inflight = getWorkspaceContext().finally(() => {
      inflight = null;
    });
  }
  return inflight;
}

export function WorkspaceProvider({ children }) {
  const [state, setState] = useState({ loading: true, workspace: null, role: null, user: null, error: null });

  const load = useCallback(async () => {
    setState((s) => ({ ...s, loading: true }));
    try {
      const result = await fetchContext();
      setState({ loading: false, workspace: result.workspace, role: result.role, user: result.user, error: null });
    } catch (error) {
      setState({ loading: false, workspace: null, role: null, user: null, error: error?.message ?? "Could not load workspace" });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const setWorkspace = useCallback((workspace) => {
    setState((s) => ({ ...s, workspace }));
  }, []);

  return (
    <WorkspaceContext.Provider value={{ ...state, reload: load, setWorkspace }}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error("useWorkspace must be used inside WorkspaceProvider");
  return ctx;
}
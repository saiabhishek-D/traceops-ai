"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { controlApi, monitoringClient } from "../../lib/monitoring/client";
import type { Workspace } from "../../lib/monitoring/types";

type Theme = "light" | "dark";
type ApiStatus = "checking" | "reachable" | "unavailable";

interface WorkspaceContext {
  workspace: Workspace | null;
  setWorkspace: (value: Workspace) => void;
  error: string | null;
  refreshing: boolean;
  refresh: () => Promise<void>;
  apiStatus: ApiStatus;
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

const Context = createContext<WorkspaceContext | null>(null);
const themeKey = "traceops.theme";

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(true);
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");
  const [theme, setThemeState] = useState<Theme>("light");
  const active = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setRefreshing(true);
    setError(null);
    setApiStatus("checking");

    const loadWorkspace = monitoringClient.workspace().then(
      (value) => { if (!controller.signal.aborted) setWorkspace(value); },
      () => { if (!controller.signal.aborted) setError("The demo workspace could not be loaded."); },
    );
    const checkApi = controlApi(controller.signal).then(
      (reachable) => { if (!controller.signal.aborted) setApiStatus(reachable ? "reachable" : "unavailable"); },
      () => { if (!controller.signal.aborted) setApiStatus("unavailable"); },
    );
    await Promise.all([loadWorkspace, checkApi]);
    if (!controller.signal.aborted) setRefreshing(false);
  }, []);

  const setTheme = useCallback((value: Theme) => {
    setThemeState(value);
    document.documentElement.dataset.theme = value;
    try { localStorage.setItem(themeKey, value); } catch { /* Theme remains active for this session. */ }
  }, []);

  useEffect(() => {
    let mounted = true;
    queueMicrotask(() => {
      if (!mounted) return;
      let saved: string | null = null;
      try { saved = localStorage.getItem(themeKey); } catch { /* Use default. */ }
      if (saved === "dark") setTheme("dark");
      void refresh();
    });
    return () => {
      mounted = false;
      active.current?.abort();
    };
  }, [refresh, setTheme]);

  return <Context.Provider value={{ workspace, setWorkspace, error, refreshing, refresh, apiStatus, theme, setTheme }}>{children}</Context.Provider>;
}

export function useWorkspace() {
  const value = useContext(Context);
  if (!value) throw new Error("WorkspaceProvider is required.");
  return value;
}

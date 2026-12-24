"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { ApiError, controlApi, dataMode, endSession, monitoringClient } from "../../lib/monitoring/client";
import { demoAdapter } from "../../lib/monitoring/demo-adapter";
import type { MonitoringClient, Workspace } from "../../lib/monitoring/types";

type Theme = "light" | "dark";
type ApiStatus = "checking" | "reachable" | "unavailable";

interface WorkspaceContext {
  client: MonitoringClient;
  publicDemo: boolean;
  pathFor: (path: string) => string;
  workspace: Workspace | null;
  setWorkspace: (value: Workspace) => void;
  error: string | null;
  refreshing: boolean;
  refreshVersion: number;
  refresh: () => Promise<void>;
  apiStatus: ApiStatus;
  theme: Theme;
  setTheme: (theme: Theme) => void;
  mode: "demo" | "live" | null;
  authRequired: boolean;
  signOut: () => Promise<void>;
}

const Context = createContext<WorkspaceContext | null>(null);
const themeKey = "traceops.theme";

export function WorkspaceProvider({ children, publicDemo = false }: { children: ReactNode; publicDemo?: boolean }) {
  const [workspace, setWorkspaceState] = useState<Workspace | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(true);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [apiStatus, setApiStatus] = useState<ApiStatus>("checking");
  const [theme, setThemeState] = useState<Theme>("light");
  const [mode, setMode] = useState<"demo" | "live" | null>(publicDemo ? "demo" : null);
  const [authRequired, setAuthRequired] = useState(false);
  const active = useRef<AbortController | null>(null);
  const revision = useRef(0);
  const hasWorkspace = workspace !== null;
  const client = publicDemo ? demoAdapter : monitoringClient;
  const pathFor = (path: string) => publicDemo ? (path === "/" ? "/demo" : "/demo" + path) : path;

  const setWorkspace = useCallback((value: Workspace) => {
    revision.current += 1;
    setWorkspaceState(value);
    setAuthRequired(false);
  }, []);

  const loadWorkspace = useCallback(async (signal?: AbortSignal) => {
    const requested = ++revision.current;
    let currentMode: "demo" | "live" | null = null;
    try {
      currentMode = publicDemo ? "demo" : await dataMode();
      if (signal?.aborted || requested !== revision.current) return;
      setMode(currentMode);
      const snapshot = await client.workspace();
      if (!signal?.aborted && requested === revision.current) {
        setWorkspaceState(snapshot);
        setAuthRequired(false);
        setError(null);
      }
    } catch (reason) {
      if (signal?.aborted || requested !== revision.current) return;
      if (reason instanceof ApiError && reason.status === 401) {
        setWorkspaceState(null);
        setAuthRequired(true);
        setError(null);
      } else setError(currentMode === "demo" ? "The demo workspace could not be loaded." : "The workspace could not be loaded. Try refreshing.");
    }
  }, [client, publicDemo]);

  const refresh = useCallback(async () => {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setRefreshing(true);
    setRefreshVersion((version) => version + 1);
    setError(null);
    setApiStatus("checking");

    const checkApi = publicDemo ? Promise.resolve() : controlApi(controller.signal).then(
      (reachable) => { if (!controller.signal.aborted) setApiStatus(reachable ? "reachable" : "unavailable"); },
      () => { if (!controller.signal.aborted) setApiStatus("unavailable"); },
    );
    await Promise.all([loadWorkspace(controller.signal), checkApi]);
    if (!controller.signal.aborted) setRefreshing(false);
  }, [loadWorkspace, publicDemo]);

  const signOut = useCallback(async () => {
    try {
      await endSession();
      active.current?.abort();
      revision.current += 1;
      setWorkspaceState(null);
      setRefreshing(false);
      setAuthRequired(true);
      setError(null);
    } catch {
      setError("Sign-out failed. Try again.");
    }
  }, []);

  useEffect(() => {
    if (mode !== "live" || authRequired || !hasWorkspace) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadWorkspace();
    }, 10000);
    return () => window.clearInterval(timer);
  }, [mode, authRequired, hasWorkspace, loadWorkspace]);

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

  return <Context.Provider value={{ client, publicDemo, pathFor, workspace, setWorkspace, error, refreshing, refreshVersion, refresh, apiStatus, theme, setTheme, mode, authRequired, signOut }}>{children}</Context.Provider>;
}

export function useWorkspace() {
  const value = useContext(Context);
  if (!value) throw new Error("WorkspaceProvider is required.");
  return value;
}

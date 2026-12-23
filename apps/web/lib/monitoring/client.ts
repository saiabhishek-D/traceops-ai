import { demoAdapter } from "./demo-adapter";
import type { MonitoringClient, Telemetry, Workspace } from "./types";

export { resetDemoWorkspace } from "./demo-adapter";

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

let modeRequest: Promise<"live" | "demo"> | undefined;

export function dataMode() {
  modeRequest ??= fetch("/api/mode", { cache: "no-store" }).then(async (response) => {
    if (!response.ok) throw new Error("Workspace configuration is unavailable");
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || !("mode" in data) || (data.mode !== "demo" && data.mode !== "live")) {
      throw new Error("Workspace configuration is invalid");
    }
    return data.mode;
  }).catch((error) => { modeRequest = undefined; throw error; });
  return modeRequest;
}

async function request<T>(path: string, method = "GET", payload?: object): Promise<T> {
  const response = await fetch("/api/backend/" + path, {
    method, credentials: "same-origin", cache: "no-store",
    headers: payload ? { "content-type": "application/json" } : undefined,
    body: payload ? JSON.stringify(payload) : undefined,
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    const message = data?.error?.fields?.[0]?.message ?? data?.error?.message;
    throw new ApiError(response.status, typeof message === "string" ? message : "The request could not be completed");
  }
  return response.status === 204 ? undefined as T : await response.json() as T;
}

async function source<T>(demo: () => Promise<T>, live: () => Promise<T>) {
  return (await dataMode()) === "demo" ? demo() : live();
}

export const monitoringClient: MonitoringClient = {
  workspace: () => source(demoAdapter.workspace, () => request<Workspace>("workspace")),
  telemetry: (range) => source(() => demoAdapter.telemetry(range), () => request<Telemetry>("telemetry?range=" + range)),
  saveMonitor: (input, id) => source(() => demoAdapter.saveMonitor(input, id),
    () => request<Workspace>(id ? "monitors/" + id : "monitors", id ? "PUT" : "POST", input)),
  deleteMonitor: (id) => source(() => demoAdapter.deleteMonitor(id), () => request<Workspace>("monitors/" + id, "DELETE")),
  updateIncident: (id, status) => source(() => demoAdapter.updateIncident(id, status),
    () => request<Workspace>("incidents/" + id, "PATCH", { status })),
  readNotices: () => source(demoAdapter.readNotices, () => request<Workspace>("alerts/read", "POST")),
};

export function requestCheck(id: string) {
  return request<Workspace>("monitors/" + id + "/check", "POST");
}

export function signIn(mode: "login" | "register", email: string, password: string, invite?: string) {
  return request<{ email: string }>("auth/" + mode, "POST", { email, password, invite });
}

export function endSession() {
  return request<void>("auth/logout", "POST");
}

export async function controlApi(signal: AbortSignal): Promise<boolean> {
  const response = await fetch("/api/control-status", { cache: "no-store", signal });
  if (!response.ok) throw new Error("Could not check the control API.");
  const result: unknown = await response.json();
  if (!result || typeof result !== "object" || !("reachable" in result) || typeof result.reachable !== "boolean") {
    throw new Error("Unexpected control API response.");
  }
  return result.reachable;
}

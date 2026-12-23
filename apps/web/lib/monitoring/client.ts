import { demoAdapter } from "./demo-adapter";
import type { MonitoringClient } from "./types";

export { resetDemoWorkspace } from "./demo-adapter";
export const monitoringClient: MonitoringClient = demoAdapter;

export async function controlApi(signal: AbortSignal): Promise<boolean> {
  const response = await fetch("/api/control-status", { cache: "no-store", signal });
  if (!response.ok) throw new Error("Could not check the control API.");
  const result: unknown = await response.json();
  if (!result || typeof result !== "object" || !("reachable" in result) || typeof result.reachable !== "boolean") {
    throw new Error("Unexpected control API response.");
  }
  return result.reachable;
}

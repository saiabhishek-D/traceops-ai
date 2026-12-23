import { demoTelemetry, initialWorkspace } from "./fixture";
import type { Activity, MonitoringClient, Workspace } from "./types";
import { normalizeMonitor } from "./validation";

const storageKey = "traceops.workspace.v1";

export function resetDemoWorkspace() {
  window.localStorage.removeItem(storageKey);
}

function readWorkspace(): Workspace {
  const stored = window.localStorage.getItem(storageKey);
  if (!stored) return initialWorkspace;
  const value: unknown = JSON.parse(stored);
  if (!value || typeof value !== "object" || !("source" in value) || value.source !== "demo" ||
      !("monitors" in value) || !Array.isArray(value.monitors) ||
      !("incidents" in value) || !Array.isArray(value.incidents) ||
      !("activity" in value) || !Array.isArray(value.activity) ||
      !("notices" in value) || !Array.isArray(value.notices)) {
    throw new Error("The saved demo workspace could not be read.");
  }
  return { ...initialWorkspace, monitors: value.monitors, incidents: value.incidents, activity: value.activity, notices: value.notices };
}

function writeWorkspace(workspace: Workspace, event?: Omit<Activity, "id" | "at">) {
  const next = event ? {
    ...workspace,
    activity: [{ ...event, id: crypto.randomUUID(), at: new Date().toISOString() }, ...workspace.activity].slice(0, 100),
  } : workspace;
  window.localStorage.setItem(storageKey, JSON.stringify(next));
  return next;
}

export const demoAdapter: MonitoringClient = {
  async workspace() { return readWorkspace(); },
  async telemetry(range) { return demoTelemetry(range); },
  async saveMonitor(input, id) {
    const fields = normalizeMonitor(input);
    const current = readWorkspace();
    if (current.monitors.some((monitor) => monitor.id !== id && monitor.name.toLowerCase() === fields.name.toLowerCase())) {
      throw new Error("A monitor with this name already exists.");
    }
    const existing = id && current.monitors.find((monitor) => monitor.id === id);
    if (id && !existing) throw new Error("This monitor is no longer available.");
    const pending = { status: "Pending" as const, httpStatus: null, latency: null, uptime: null, checkedAt: null };
    const monitor = {
      ...(existing && existing.endpoint === fields.endpoint ? existing : pending),
      ...fields,
      id: id ?? crypto.randomUUID(),
    };
    const monitors = id ? current.monitors.map((item) => item.id === id ? monitor : item) : [...current.monitors, monitor];
    return writeWorkspace({ ...current, monitors }, { category: "Monitor", title: (id ? "Updated " : "Added ") + fields.name });
  },
  async deleteMonitor(id) {
    const current = readWorkspace();
    const monitor = current.monitors.find((item) => item.id === id);
    if (!monitor) throw new Error("This monitor is no longer available.");
    return writeWorkspace({ ...current, monitors: current.monitors.filter((item) => item.id !== id) },
      { category: "Monitor", title: "Removed " + monitor.name });
  },
  async updateIncident(id, status) {
    const current = readWorkspace();
    const incident = current.incidents.find((item) => item.id === id);
    if (!incident || incident.status === "Resolved" || incident.status === status) return current;
    const entry = { at: new Date().toISOString(), title: "Status changed to " + status.toLowerCase(), detail: "Updated in the demo workspace." };
    const incidents = current.incidents.map((item) => item.id === id ? { ...item, status, timeline: [...item.timeline, entry] } : item);
    return writeWorkspace({ ...current, incidents }, { category: "Incident", title: id + " moved to " + status.toLowerCase() });
  },
  async readNotices() {
    const current = readWorkspace();
    return writeWorkspace({ ...current, notices: current.notices.map((notice) => ({ ...notice, read: true })) });
  },
};

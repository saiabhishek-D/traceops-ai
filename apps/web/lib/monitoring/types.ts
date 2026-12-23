export const ranges = ["1h", "24h", "7d", "30d"] as const;
export type Range = (typeof ranges)[number];
export const statuses = ["Healthy", "Degraded", "Down", "Pending"] as const;
export type Status = (typeof statuses)[number];
export type Severity = "Critical" | "Warning" | "Informational";
export type IncidentStatus = "Investigating" | "Monitoring" | "Resolved";

export interface MonitorInput { name: string; endpoint: string }
export interface Monitor extends MonitorInput {
  id: string;
  status: Status;
  httpStatus: number | null;
  latency: number | null;
  uptime: number | null;
  checkedAt: string | null;
}

export interface TimelineEvent { at: string; title: string; detail: string }
export interface Incident {
  id: string;
  title: string;
  service: string;
  severity: Severity;
  status: IncidentStatus;
  detectedAt: string;
  detail: string;
  timeline: TimelineEvent[];
}

export interface Anomaly {
  id: string;
  service: string;
  title: string;
  at: string;
  confidence: number;
  expected: number;
  actual: number;
  explanation: string;
}

export interface Activity { id: string; category: "Monitor" | "Incident" | "System"; title: string; at: string }
export interface Notice { id: string; title: string; detail: string; at: string; read: boolean }
export interface Workspace {
  source: "demo" | "live";
  monitors: Monitor[];
  incidents: Incident[];
  anomalies: Anomaly[];
  activity: Activity[];
  notices: Notice[];
}

export interface MetricPoint {
  at: string;
  latency: number;
  uptime: number;
  success: number;
  error: number;
  anomalies: number;
}

export interface Summary { latency: number; uptime: number; failures: number }
export interface Telemetry {
  points: MetricPoint[];
  current: Summary;
  previous: Summary;
  endsAt: string;
}

export interface MonitoringClient {
  workspace(): Promise<Workspace>;
  telemetry(range: Range): Promise<Telemetry>;
  saveMonitor(input: MonitorInput, id?: string): Promise<Workspace>;
  deleteMonitor(id: string): Promise<Workspace>;
  updateIncident(id: string, status: IncidentStatus): Promise<Workspace>;
  readNotices(): Promise<Workspace>;
}

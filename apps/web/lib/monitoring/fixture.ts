import type { Anomaly, Incident, Monitor, Range, Summary, Telemetry, Workspace } from "./types";

const end = Date.parse("2026-12-13T12:00:00Z");
const stamp = (minutesAgo: number) => new Date(end - minutesAgo * 60_000).toISOString();

const monitors: Monitor[] = [
  { id: "checkout", name: "Checkout API", endpoint: "https://checkout.example.test/health", status: "Down", httpStatus: 503, latency: 842, uptime: 96.74, checkedAt: stamp(1) },
  { id: "payments", name: "Payments API", endpoint: "https://payments.example.test/health", status: "Degraded", httpStatus: 200, latency: 326, uptime: 99.82, checkedAt: stamp(1) },
  { id: "gateway", name: "API Gateway", endpoint: "https://gateway.example.test/health", status: "Healthy", httpStatus: 200, latency: 92, uptime: 100, checkedAt: stamp(2) },
  { id: "identity", name: "Identity Service", endpoint: "https://identity.example.test/health", status: "Healthy", httpStatus: 200, latency: 114, uptime: 99.98, checkedAt: stamp(1) },
  { id: "catalog", name: "Catalog API", endpoint: "https://catalog.example.test/health", status: "Healthy", httpStatus: 200, latency: 148, uptime: 99.99, checkedAt: stamp(2) },
  { id: "orders", name: "Orders API", endpoint: "https://orders.example.test/health", status: "Healthy", httpStatus: 200, latency: 165, uptime: 99.97, checkedAt: stamp(2) },
  { id: "events", name: "Events Ingest", endpoint: "https://events.example.test/health", status: "Healthy", httpStatus: 204, latency: 74, uptime: 100, checkedAt: stamp(3) },
  { id: "notify", name: "Notifications API", endpoint: "https://notify.example.test/health", status: "Healthy", httpStatus: 200, latency: 121, uptime: 99.99, checkedAt: stamp(3) },
];

const incidents: Incident[] = [
  { id: "INC-1042", title: "Checkout API returning 503 responses", service: "Checkout API", severity: "Critical", status: "Investigating", detectedAt: stamp(22),
    detail: "Three consecutive synthetic checks returned HTTP 503. Checkout availability is below its baseline.",
    timeline: [
      { at: stamp(22), title: "Incident opened", detail: "Availability rule observed three consecutive failures." },
      { at: stamp(13), title: "Failure persisted", detail: "A subsequent probe returned HTTP 503." },
    ] },
  { id: "INC-1041", title: "Elevated payment processing latency", service: "Payments API", severity: "Warning", status: "Monitoring", detectedAt: stamp(95),
    detail: "Successful responses are taking longer than the expected latency baseline.",
    timeline: [
      { at: stamp(95), title: "Latency exceeded threshold", detail: "Observed latency crossed the configured demo threshold." },
      { at: stamp(45), title: "Recovery being monitored", detail: "Success rate recovered while latency remains elevated." },
    ] },
  { id: "INC-1038", title: "Temporary identity probe timeouts", service: "Identity Service", severity: "Informational", status: "Resolved", detectedAt: stamp(540),
    detail: "A short series of probe timeouts recovered after two successful checks.",
    timeline: [
      { at: stamp(540), title: "Incident opened", detail: "The monitor exceeded its configured deadline." },
      { at: stamp(515), title: "Incident resolved", detail: "Two consecutive probes succeeded." },
    ] },
];

const anomalies: Anomaly[] = [
  { id: "A-25", service: "Checkout API", title: "Latency spike during availability drop", at: stamp(25), confidence: 97, expected: 184, actual: 842,
    explanation: "Simulated probes rose to 842 ms against a 184 ms baseline. Compare upstream timing and the first failed probe to investigate the correlation." },
  { id: "A-24", service: "Payments API", title: "Response time above baseline", at: stamp(95), confidence: 89, expected: 146, actual: 326,
    explanation: "The synthetic signal shows a slower endpoint while HTTP success remains intact. Review dependency latency and recent changes." },
  { id: "A-23", service: "Identity Service", title: "Short-lived increase in latency", at: stamp(540), confidence: 78, expected: 114, actual: 268,
    explanation: "The simulated spike resolved within the observation window. Compare adjacent probes to determine whether the increase recurs." },
  { id: "A-22", service: "API Gateway", title: "Transient gateway slowdown", at: stamp(3500), confidence: 81, expected: 92, actual: 210,
    explanation: "The fixture models a transient increase that did not recur. Check per-route timing and upstream latency if this pattern repeats." },
];

export const initialWorkspace: Workspace = {
  source: "demo",
  monitors, incidents, anomalies,
  activity: [
    { id: "act-1", category: "Incident", title: "Checkout availability incident opened", at: stamp(22) },
    { id: "act-2", category: "System", title: "Payments latency anomaly detected", at: stamp(95) },
    { id: "act-3", category: "Incident", title: "Identity probe timeouts resolved", at: stamp(515) },
    { id: "act-4", category: "Monitor", title: "API Gateway monitor configured", at: stamp(1800) },
  ],
  notices: [
    { id: "n1", title: "Checkout API is down", detail: "A critical availability incident is investigating.", at: stamp(22), read: false },
    { id: "n2", title: "Payments latency anomaly", detail: "Observed latency exceeded its baseline.", at: stamp(95), read: false },
  ],
};

const windows: Record<Range, [minutes: number, buckets: number]> = {
  "1h": [60, 12], "24h": [1440, 24], "7d": [10080, 28], "30d": [43200, 30],
};
const round = (value: number) => Math.round(value * 100) / 100;

function sample(start: number, stop: number) {
  let requests = 0;
  let failures = 0;
  let latencySum = 0;
  for (let minute = start; minute < stop; minute += 5) {
    const phase = minute / 5;
    const wave = Math.sin(phase / 3.1) * 24 + Math.sin(phase / 8.4) * 19;
    const burst = [18, 56, 104, 199, 241].reduce(
      (sum, center, index) => sum + Math.max(0, 1 - Math.abs(phase - center) / (4 + index)) * (55 + index * 17), 0,
    );
    const count = 190 + Math.round(35 * Math.cos(phase / 13));
    const errors = Math.max(0, Math.round(Math.sin(phase / 4) * 1.1 + burst / 25));
    requests += count;
    failures += errors;
    latencySum += (count - errors) * (138 + wave + burst + (minute < 60 ? 12 : 0));
  }
  const success = requests - failures;
  return { requests, failures, latency: Math.round(latencySum / success), uptime: round(100 * success / requests) };
}

function summarize(start: number, stop: number): Summary {
  const { latency, uptime, failures } = sample(start, stop);
  return { latency, uptime, failures };
}

export function demoTelemetry(range: Range): Telemetry {
  const [minutes, buckets] = windows[range];
  const width = minutes / buckets;
  const points = Array.from({ length: buckets }, (_, index) => {
    const stop = minutes - index * width;
    const start = stop - width;
    const { latency, uptime } = sample(start, stop);
    const detected = anomalies.filter((item) => Date.parse(item.at) > Date.parse(stamp(stop)) && Date.parse(item.at) <= Date.parse(stamp(start)));
    return { at: stamp(start), latency, uptime, success: uptime, error: round(100 - uptime), anomalies: detected.length };
  });
  return { points, current: summarize(0, minutes), previous: summarize(minutes, 2 * minutes), endsAt: stamp(0) };
}

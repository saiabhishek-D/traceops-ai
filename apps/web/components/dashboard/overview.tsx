"use client";

import { Activity, ArrowDown, ArrowRight, ArrowUp, ChartNoAxesCombined, CircleAlert, Clock3, Gauge, Globe2, HeartPulse, Radio, ShieldCheck, TriangleAlert } from "lucide-react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useState, type ReactNode } from "react";
import { monitoringClient } from "../../lib/monitoring/client";
import { dateLabel, number } from "../../lib/monitoring/format";
import { ranges, statuses, type Range, type Telemetry, type Workspace } from "../../lib/monitoring/types";
import { Badge, Empty, ErrorState, PageHeader, Skeleton, statusTone } from "./common";
import { useWorkspace } from "./workspace";

const Trend = dynamic(() => import("./charts").then((module) => module.TrendChart), { loading: () => <div className="skeleton chart-skeleton" /> });
const Availability = dynamic(() => import("./charts").then((module) => module.AvailabilityChart));
const Sparkline = dynamic(() => import("./charts").then((module) => module.Sparkline));

const rangeLabels: Record<Range, string> = { "1h": "1 hour", "24h": "24 hours", "7d": "7 days", "30d": "30 days" };
const chartDefinitions = [
  { title: "Response time", description: "Mean latency of successful requests", unit: "ms", series: [{ key: "latency", label: "Response time", color: "var(--chart-teal)" }] },
  { title: "Uptime history", description: "Successful checks across the selected window", unit: "%", series: [{ key: "uptime", label: "Uptime", color: "var(--chart-teal)" }] },
  { title: "Request outcomes", description: "Successful and failed requests by interval", unit: "%", series: [{ key: "success", label: "Success", color: "var(--chart-teal)" }, { key: "error", label: "Failure", color: "var(--red)" }] },
  { title: "Error rate", description: "Share of requests that returned a failure", unit: "%", series: [{ key: "error", label: "Error rate", color: "var(--red)" }] },
  { title: "Detected anomalies", description: "Latency signals by detection time", unit: "", series: [{ key: "anomalies", label: "Anomalies", color: "var(--chart-violet)", kind: "bar" }] },
] as const;

function Change({ value, unit, positive }: { value: number; unit: string; positive: boolean }) {
  const Icon = value < 0 ? ArrowDown : ArrowUp;
  return <span className={"metric-change " + (Math.abs(value) < 0.005 ? "neutral-text" : positive ? "good-text" : "warning-text")}>
    {Math.abs(value) < 0.005 ? "No change" : <><Icon size={12} />{Math.abs(value).toFixed(unit === " pp" ? 2 : 1)}{unit}</>}
    <span className="muted"> vs previous</span>
  </span>;
}

function Stat({ label, value, icon: Icon, detail }: { label: string; value: ReactNode; icon: typeof Globe2; detail: ReactNode }) {
  return <article className="stat panel"><div className="stat-label">{label}<span><Icon size={16} strokeWidth={1.8} /></span></div><strong>{value}</strong><div className="stat-detail">{detail}</div></article>;
}

function ChartCard({ index, data, range, demo }: { index: number; data: Telemetry; range: Range; demo: boolean }) {
  const item = chartDefinitions[index];
  const hasValues = index === 4 ? data.points.some((point) => point.anomalies > 0)
    : data.points.some((point) => point[item.series[0].key] !== null);
  return <section className={"panel chart-card" + (index === 0 ? " response-card" : "")}>
    <div className="card-header"><div><h2>{item.title}</h2><p>{item.description}</p></div>
      {index === 0 && <span className="chart-key"><i />Latency</span>}</div>
    {hasValues ? <Trend title={item.title} points={data.points} range={range} series={[...item.series]} unit={item.unit} domain={index === 1 ? [demo ? 97 : 0, 100] : index === 2 ? [0, 100] : undefined} />
      : <Empty title={index === 4 ? "No detected anomalies" : "No observed data"} message="Choose another time range or wait for more checks." />}
  </section>;
}

export function Overview({ workspace }: { workspace: Workspace }) {
  const { refreshVersion } = useWorkspace();
  const [range, setRange] = useState<Range>("24h");
  const [snapshot, setSnapshot] = useState<{ range: Range; data: Telemetry } | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const demo = workspace.source === "demo";
  useEffect(() => {
    let current = true;
    let busy = false;
    async function load() {
      if (busy) return;
      busy = true;
      try {
        const result = await monitoringClient.telemetry(range);
        if (current) { setSnapshot({ range, data: result }); setFailed(false); }
      } catch { if (current) setFailed(true); }
      finally { busy = false; }
    }
    void load();
    const timer = demo ? undefined : window.setInterval(() => {
      if (document.visibilityState === "visible") void load();
    }, 10000);
    return () => { current = false; window.clearInterval(timer); };
  }, [range, attempt, demo, refreshVersion]);

  const data = snapshot?.range === range ? snapshot.data : null;
  const active = workspace.incidents.filter((item) => item.status !== "Resolved");
  const counts = statuses.map((name) => ({ name, value: workspace.monitors.filter((item) => item.status === name).length }));
  const healthy = counts.find(({ name }) => name === "Healthy")?.value ?? 0;
  const unhealthy = counts.filter(({ name }) => name === "Degraded" || name === "Down").reduce((sum, item) => sum + item.value, 0);
  const { current, previous } = data ?? {};
  const percentage = (value: number | null, baseline: number | null) => value !== null && baseline ? (value - baseline) * 100 / baseline : null;
  const latencyChange = current && previous ? percentage(current.latency, previous.latency) : null;
  const failureChange = current && previous ? percentage(current.failures, previous.failures) : null;
  const uptimeChange = current?.uptime != null && previous?.uptime != null ? current.uptime - previous.uptime : null;

  return <>
    <PageHeader title="Operations overview" description="Track API health, latency, and active incidents across your workspace."
      actions={<fieldset className="range-picker"><legend className="sr-only">Time range</legend>
        {ranges.map((option) => <button type="button" title={rangeLabels[option]} aria-label={rangeLabels[option]} aria-pressed={range === option} key={option}
          onClick={() => { setFailed(false); setRange(option); }}>{option}</button>)}</fieldset>} />
    <section className="overview-banner" aria-label="Workspace health summary">
      <div className="banner-content">
        <div className="banner-kicker"><Radio size={14} /> MONITORING WORKSPACE <span>{demo ? "Demo data" : "Live probes"}</span></div>
        <h2>{active.length ? "Some services need attention" : "No active incidents"}</h2>
        <p>{healthy} healthy {healthy === 1 ? "service" : "services"} · {active.length} active {active.length === 1 ? "incident" : "incidents"}</p>
        <Link href={active.length ? "/incidents" : "/services"}>{active.length ? "Review incidents" : "View services"} <ArrowRight size={15} /></Link>
      </div>
      {data && (demo || current?.latency != null) && <div className="banner-chart"><span><Activity size={14} /> Response time · {rangeLabels[range]}</span><Sparkline points={data.points} /></div>}
    </section>

    {failed ? <ErrorState message="The telemetry window could not be loaded." retry={() => { setFailed(false); setAttempt(attempt + 1); }} />
      : !data || !current || !previous ? <Skeleton cards={6} /> : <>
        <div className="metrics-grid">
          <Stat label="Monitored APIs" icon={Globe2} value={workspace.monitors.length} detail="In this workspace" />
          <Stat label="Overall uptime" icon={ShieldCheck} value={current.uptime == null ? "—" : current.uptime.toFixed(2) + "%"} detail={uptimeChange === null ? "No comparison" : <Change value={uptimeChange} unit=" pp" positive={uptimeChange >= 0} />} />
          <Stat label="Avg. response time" icon={Clock3} value={current.latency == null ? "—" : <>{current.latency}<small> ms</small></>}
            detail={latencyChange === null ? "No comparison" : <Change value={latencyChange} unit="%" positive={latencyChange <= 0} />} />
          <Stat label="Active incidents" icon={CircleAlert} value={active.length} detail={<span className={active.length ? "warning-text" : "muted"}>{active.filter((item) => item.severity === "Critical").length} critical</span>} />
          <Stat label="Failed requests" icon={TriangleAlert} value={number.format(current.failures)} detail={failureChange === null
            ? "No prior failures" : <Change value={failureChange} unit="%" positive={failureChange <= 0} />} />
          <Stat label="Service health" icon={HeartPulse} value={<>{healthy}<small> / {unhealthy}</small></>} detail={<span><span className="good-text">Healthy</span> / <span className="warning-text">unhealthy</span></span>} />
        </div>
        <div className="primary-charts">
          <ChartCard index={0} data={data} range={range} demo={demo} />
          <section className="panel chart-card availability-card"><div className="card-header"><div><h2>Service availability</h2><p>Latest monitor status by service</p></div><Gauge size={18} className="muted" /></div>
            <Availability counts={counts} /></section>
        </div>
        <section className="panel overview-incidents">
          <div className="card-header"><div><h2>Active incidents</h2><p>Incidents that are investigating or being monitored</p></div><Link className="text-link" href="/incidents">View all <ArrowRight size={15} /></Link></div>
          {active.length ? active.map((incident) => <Link key={incident.id} className="incident-preview" href={"/incidents?incident=" + encodeURIComponent(incident.id)}>
            <span className={"preview-icon tone-" + statusTone[incident.severity]}><CircleAlert size={17} /></span><span><strong>{incident.title}</strong><small>{incident.service} · {dateLabel(incident.detectedAt)}</small></span>
            <Badge label={incident.severity} tone={statusTone[incident.severity]} /><ArrowRight size={15} className="muted" />
          </Link>) : <Empty title="No active incidents" message="Resolved incidents are available in the incident history." />}
        </section>
        <div className="section-heading"><ChartNoAxesCombined size={19} /><h2>Monitoring trends</h2><span>{demo ? "Demo samples through" : "Window ending"} {dateLabel(data.endsAt)}</span></div>
        <div className="secondary-charts">{[1, 2, 3, 4].map((index) => <ChartCard key={index} index={index} data={data} range={range} demo={demo} />)}</div>
      </>}
  </>;
}

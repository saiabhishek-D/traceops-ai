"use client";

import { ArrowUpRight, CircleAlert, Clock3, History, ScanLine } from "lucide-react";
import { useState } from "react";
import { monitoringClient } from "../../lib/monitoring/client";
import { dateLabel } from "../../lib/monitoring/format";
import type { IncidentStatus, Workspace } from "../../lib/monitoring/types";
import { Button } from "../ui/button";
import { Badge, Empty, ErrorState, PageHeader, statusTone } from "./common";
import { useWorkspace } from "./workspace";

export function Incidents({ workspace, incidentId }: { workspace: Workspace; incidentId: string }) {
  const { setWorkspace } = useWorkspace();
  const [selected, setSelected] = useState(incidentId);
  const [severity, setSeverity] = useState("All severities");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const list = workspace.incidents.filter((incident) => severity === "All severities" || incident.severity === severity);
  const incident = list.find((item) => item.id === selected) ?? list[0];

  async function changeStatus(status: IncidentStatus) {
    if (!incident) return;
    setPending(true);
    setError("");
    try { setWorkspace(await monitoringClient.updateIncident(incident.id, status)); }
    catch { setError("The incident status could not be saved."); }
    finally { setPending(false); }
  }

  return <>
    <PageHeader title="Incidents" description="Investigate disruptions and review their event timelines."
      actions={<label className="inline-field"><select aria-label="Filter incidents by severity" value={severity} onChange={(event) => setSeverity(event.target.value)}>
        {["All severities", "Critical", "Warning", "Informational"].map((item) => <option key={item}>{item}</option>)}</select></label>} />
    <div className="detail-grid">
      <section className="panel record-list"><div className="card-header"><div><h2>Incident queue</h2><p>{list.length} {workspace.source === "demo" ? "demo records" : "records"}</p></div><CircleAlert size={18} className="muted" /></div>
        {!list.length ? <Empty title="No incidents" message="No incidents match this severity." /> : list.map((item) => <button key={item.id} type="button" className="record-button"
          aria-pressed={incident?.id === item.id} onClick={() => { setSelected(item.id); setError(""); }}>
          <span><small>{item.id} · {item.status}</small><strong>{item.title}</strong><small>{item.service} · {dateLabel(item.detectedAt)}</small></span>
          <Badge label={item.severity} tone={statusTone[item.severity]} /></button>)}
      </section>
      <section className="panel record-detail" aria-label="Incident details">
        {!incident ? <Empty title="No incident selected" message="Incident details appear when a record is available." /> : <>
          <div className="detail-top"><span className="muted">{incident.id}</span><Badge label={incident.status} tone={incident.status === "Resolved" ? "good" : "info"} /></div>
          <h2>{incident.title}</h2><p className="muted">{incident.detail}</p>
          <dl className="detail-properties"><div><dt>Affected service</dt><dd>{incident.service}</dd></div><div><dt>Severity</dt><dd>{incident.severity}</dd></div><div><dt>Detected</dt><dd>{dateLabel(incident.detectedAt)}</dd></div></dl>
          {incident.status !== "Resolved" && <div className="detail-actions">
            {incident.status === "Investigating" && <Button disabled={pending} onClick={() => void changeStatus("Monitoring")}>Mark as monitoring</Button>}
            <Button variant="primary" disabled={pending} onClick={() => void changeStatus("Resolved")}>Resolve incident</Button>
          </div>}
          {error && <ErrorState message={error} />}
          <h3 className="timeline-title"><History size={19} />Incident timeline</h3>
          <ol className="timeline">{incident.timeline.map((event) => <li key={event.at + event.title}>
            <time dateTime={event.at}>{dateLabel(event.at)}</time><strong>{event.title}</strong><p>{event.detail}</p>
          </li>)}</ol>
        </>}
      </section>
    </div>
  </>;
}

export function Anomalies({ workspace }: { workspace: Workspace }) {
  const [selected, setSelected] = useState("");
  const [filter, setFilter] = useState("All services");
  const services = Array.from(new Set(workspace.anomalies.map((item) => item.service)));
  const history = workspace.anomalies.filter((item) => filter === "All services" || item.service === filter);
  const anomaly = history.find((item) => item.id === selected) ?? history[0];
  const demo = workspace.source === "demo";
  return <>
    <PageHeader title="Anomaly Detection" description="Compare expected and observed latency signals."
      actions={<label className="inline-field"><select aria-label="Filter anomalies by service" value={filter} onChange={(event) => setFilter(event.target.value)}>{["All services", ...services].map((service) => <option key={service}>{service}</option>)}</select></label>} />
    <div className="demo-notice"><ScanLine size={19} /><div><strong>{demo ? "Simulated ML results" : "Anomaly scores"}</strong><p>{demo ? "Confidence scores, baselines, and explanations are generated from demo fixtures." : "Higher scores indicate stronger deviations within the same detection method. Isolation Forest and MAD scores use different scales."}</p></div></div>
    <div className="detail-grid">
      <section className="panel record-list"><div className="card-header"><div><h2>Anomaly history</h2><p>{history.length} detected {demo ? "demo signals" : "signals"}</p></div><Clock3 size={18} className="muted" /></div>
        {!history.length ? <Empty title="No anomalies" message="No signals match the current filter." /> : history.map((item) => <button key={item.id} type="button" className="record-button"
          aria-pressed={item.id === anomaly?.id} onClick={() => setSelected(item.id)}>
          <span><small>{item.service} · {dateLabel(item.at)}</small><strong>{item.title}</strong><small>{item.actual} ms observed · {item.expected} ms expected</small></span>
          <Badge label={"confidence" in item ? item.confidence + "% confidence" : "Score " + item.score.toFixed(3)} tone="info" /></button>)}
      </section>
      <section className="panel record-detail" aria-label="Anomaly explanation">
        {anomaly ? <>
          <div className="detail-top"><Badge label={"confidence" in anomaly ? "Demo signal" : anomaly.method === "isolation_forest" ? "Isolation Forest" : "MAD fallback"} tone="info" /><span className="muted">{dateLabel(anomaly.at)}</span></div>
          <h2>{anomaly.title}</h2><p className="muted">{anomaly.service} · {"confidence" in anomaly ? anomaly.confidence + "% simulated confidence" : "Score " + anomaly.score.toFixed(3)}</p>
          {"seededHistory" in anomaly && <p className="muted">{anomaly.historySize} baseline samples · {anomaly.seededHistory} seeded</p>}
          <div className="comparison" aria-label="Latency comparison">
            {[{ label: "Expected latency", value: anomaly.expected, color: "var(--chart-teal)" }, { label: "Observed latency", value: anomaly.actual, color: "var(--chart-violet)" }].map((item) => <div key={item.label}>
              <span>{item.label}<strong>{item.value} ms</strong></span><div className="comparison-track"><i style={{ width: item.value / Math.max(anomaly.actual, anomaly.expected) * 100 + "%", background: item.color }} /></div>
            </div>)}
          </div>
          <div className="explanation"><h3><ArrowUpRight size={17} />Incident explanation</h3><p>{anomaly.explanation}</p></div>
        </> : <Empty title="No signal selected" message="The explanation appears when a signal is available." />}
      </section>
    </div>
  </>;
}

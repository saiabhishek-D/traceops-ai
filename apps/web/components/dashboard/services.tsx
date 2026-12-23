"use client";

import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { Activity, Filter, MoreHorizontal, Pencil, Play, Plus, Search, Trash2 } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { monitoringClient, requestCheck } from "../../lib/monitoring/client";
import { dateLabel } from "../../lib/monitoring/format";
import { statuses, type Monitor, type Workspace } from "../../lib/monitoring/types";
import { normalizeMonitor } from "../../lib/monitoring/validation";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "../ui/dialog";
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger } from "../ui/dropdown";
import { Badge, Empty, ErrorState, PageHeader, statusTone } from "./common";
import { useWorkspace } from "./workspace";

function MonitorForm({ monitor, close, live, demoEnabled }: { monitor: Monitor | null; close: () => void; live: boolean; demoEnabled?: boolean }) {
  const { setWorkspace } = useWorkspace();
  const [name, setName] = useState(monitor?.name ?? "");
  const [endpoint, setEndpoint] = useState(monitor?.endpoint ?? "");
  const [interval, setIntervalSeconds] = useState(monitor?.intervalSeconds ?? 60);
  const [timeout, setTimeoutMs] = useState(monitor?.timeoutMs ?? 3000);
  const [enabled, setEnabled] = useState(monitor?.enabled ?? true);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    try {
      const input = live ? { name, endpoint, intervalSeconds: interval, timeoutMs: timeout, enabled } : normalizeMonitor({ name, endpoint });
      setWorkspace(await monitoringClient.saveMonitor(input, monitor?.id));
      close();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The monitor could not be saved.");
    } finally { setPending(false); }
  }

  return <>
    <DialogTitle className="dialog-title">{monitor ? "Edit monitor" : "Add monitor"}</DialogTitle>
    <DialogDescription className="muted">{live ? "Configure a scheduled HTTPS health check." : "Changes are saved in this browser’s demo workspace."}</DialogDescription>
    <form className="monitor-form" onSubmit={submit} noValidate={!live}>
      <label htmlFor="monitor-name">Monitor name</label>
      <input id="monitor-name" className="field" required maxLength={100} placeholder="e.g. Inventory API" value={name} onChange={(event) => setName(event.target.value)} />
      <label htmlFor="monitor-endpoint">Endpoint URL</label>
      <input id="monitor-endpoint" className="field" type={live && demoEnabled ? "text" : "url"} required maxLength={2048} aria-describedby="endpoint-help"
        placeholder="https://api.example.test/health" value={endpoint} onChange={(event) => setEndpoint(event.target.value)} />
      <small id="endpoint-help" className="muted">{live ? "Use HTTPS and a hostname approved by the operator." : "Use an HTTP or HTTPS URL. Demo monitors never send requests to this address."}</small>
      {live && <>
        {demoEnabled && <div><Button onClick={() => setEndpoint("demo://probe")}>Use controlled demo target</Button></div>}
        <div className="grid grid-cols-2 gap-2">
          <label>Interval in seconds<input type="number" className="field" required min={30} max={3600} value={interval || ""} onChange={(event) => setIntervalSeconds(Number(event.target.value))} /></label>
          <label>Timeout in ms<input type="number" className="field" required min={250} max={10000} value={timeout || ""} onChange={(event) => setTimeoutMs(Number(event.target.value))} /></label>
        </div>
        <label className="checkbox-label"><input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />Enable scheduled checks</label>
      </>}
      {error && <ErrorState message={error} />}
      <div className="dialog-actions"><DialogClose asChild><Button disabled={pending}>Cancel</Button></DialogClose><Button variant="primary" type="submit" disabled={pending}>{pending ? "Saving…" : monitor ? "Save monitor" : "Add monitor"}</Button></div>
    </form>
  </>;
}

export function Services({ workspace, query, isMonitorView }: { workspace: Workspace; query: string; isMonitorView: boolean }) {
  const { setWorkspace } = useWorkspace();
  const [search, setSearch] = useState(query);
  const [status, setStatus] = useState("All statuses");
  const [edit, setEdit] = useState<{ monitor: Monitor | null } | null>(null);
  const [remove, setRemove] = useState<Monitor | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState<{ message: string; failed: boolean } | null>(null);
  const live = workspace.source === "live";
  const addButton = useRef<HTMLButtonElement>(null);
  const lastTrigger = useRef<HTMLElement | null>(null);
  const term = search.trim().toLowerCase();
  const filtered = workspace.monitors.filter((monitor) => (status === "All statuses" || status === monitor.status) &&
    (monitor.name + " " + monitor.endpoint).toLowerCase().includes(term));

  function restoreFocus(event: Event) {
    event.preventDefault();
    if (lastTrigger.current?.isConnected) lastTrigger.current.focus();
    else addButton.current?.focus();
  }

  function rememberMonitorTrigger(id: string) {
    lastTrigger.current = document.getElementById("monitor-actions-" + id);
  }

  async function checkMonitor(monitor: Monitor) {
    setFeedback(null);
    try {
      setWorkspace(await requestCheck(monitor.id));
      setFeedback({ message: "Check queued for " + monitor.name + ".", failed: false });
    } catch (reason) {
      setFeedback({ message: reason instanceof Error ? reason.message : "Could not queue a check.", failed: true });
    }
  }

  async function deleteMonitor() {
    if (!remove) return;
    setPending(true);
    setError("");
    try {
      setWorkspace(await monitoringClient.deleteMonitor(remove.id));
      setRemove(null);
    } catch {
      setError("The monitor could not be deleted. Try again.");
    } finally { setPending(false); }
  }

  return <>
    <PageHeader title={isMonitorView ? "API Monitors" : "Services"} description={live ? "Manage endpoints and view the latest persisted health checks." : isMonitorView
      ? "Configure the HTTP endpoints represented in this demo workspace."
      : "Review the latest simulated health checks for your services."}
      actions={<Button ref={addButton} variant="primary" onClick={() => { lastTrigger.current = addButton.current; setEdit({ monitor: null }); }}><Plus size={17} />Add monitor</Button>} />
    {feedback && (feedback.failed ? <ErrorState message={feedback.message} /> : <p className="demo-notice" role="status">{feedback.message}</p>)}
    <section className="panel monitor-panel" aria-label="Service monitors">
      <div className="table-toolbar"><div><h2>{isMonitorView ? "Monitor inventory" : "Service directory"}</h2><p>{filtered.length} of {workspace.monitors.length} monitors</p></div>
        <div className="table-controls">
          <label className="inline-field"><Search size={16} /><input aria-label="Search services" placeholder="Search services…" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <label className="inline-field status-filter"><Filter size={15} /><select aria-label="Filter by service status" value={status} onChange={(event) => setStatus(event.target.value)}>
            {["All statuses", ...statuses].map((item) => <option key={item}>{item}</option>)}</select></label>
        </div>
      </div>
      {!filtered.length ? <Empty title={workspace.monitors.length ? "No matching monitors" : "No monitors yet"} message={workspace.monitors.length ? "Try a different search or status filter." : "Add a monitor to start building your service inventory."} />
      : <table className="monitor-table" role="table"><thead><tr><th scope="col">Service / Endpoint</th><th scope="col">Status</th><th scope="col">HTTP</th><th scope="col">Response</th><th scope="col">Uptime</th><th scope="col">Last checked</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{filtered.map((monitor) => <tr key={monitor.id} role="row">
          <th scope="row" role="rowheader"><div className="service-identity"><span className="service-glyph"><Activity size={17} /></span><span><strong>{monitor.name}</strong><small title={monitor.endpoint}>{monitor.endpoint}</small></span></div></th>
          <td role="cell" data-label="Status"><Badge label={
            monitor.enabled === false ? "Paused" : monitor.stale ? "Stale" : monitor.outcome === "blocked" ? "Blocked" : monitor.status
          } tone={monitor.stale ? "warning" : statusTone[monitor.status]} /></td>
          <td role="cell" data-label="HTTP"><span className="http-code">{monitor.httpStatus ?? "—"}</span></td>
          <td role="cell" data-label="Response">{monitor.latency === null ? "—" : monitor.latency + " ms"}</td>
          <td role="cell" data-label="Uptime">{monitor.uptime === null ? "—" : monitor.uptime.toFixed(2) + "%"}</td>
          <td role="cell" data-label="Last checked">{monitor.checkedAt ? <time dateTime={monitor.checkedAt}>{dateLabel(monitor.checkedAt)}</time> : "Awaiting first check"}</td>
          <td role="cell" className="row-actions"><Dropdown><DropdownTrigger asChild><Button id={"monitor-actions-" + monitor.id} variant="ghost" className="icon-button" aria-label={"Actions for " + monitor.name}><MoreHorizontal size={19} /></Button></DropdownTrigger>
            <DropdownContent>{live && <DropdownItem disabled={monitor.enabled === false} onSelect={() => void checkMonitor(monitor)}><Play size={15} />Check now</DropdownItem>}
              <DropdownItem onSelect={() => { rememberMonitorTrigger(monitor.id); setEdit({ monitor }); }}><Pencil size={15} />Edit monitor</DropdownItem>
              <DropdownItem className="danger-text" onSelect={() => { rememberMonitorTrigger(monitor.id); setError(""); setRemove(monitor); }}><Trash2 size={15} />Delete monitor</DropdownItem></DropdownContent>
          </Dropdown></td>
        </tr>)}</tbody>
      </table>}
    </section>
    <Dialog open={Boolean(edit)} onOpenChange={(open) => { if (!open) setEdit(null); }}>
      <DialogContent onCloseAutoFocus={restoreFocus}>{edit && <MonitorForm key={edit.monitor?.id ?? "new"} monitor={edit.monitor} close={() => setEdit(null)} live={live} demoEnabled={workspace.demoEnabled} />}</DialogContent>
    </Dialog>
    <AlertDialog.Root open={Boolean(remove)} onOpenChange={(open) => { if (!open && !pending) setRemove(null); }}>
      <AlertDialog.Portal><AlertDialog.Overlay className="dialog-overlay" /><AlertDialog.Content className="dialog-content" onCloseAutoFocus={restoreFocus}>
        <AlertDialog.Title className="dialog-title">Delete monitor</AlertDialog.Title>
        <AlertDialog.Description className="muted">Remove {remove?.name} from the inventory? Past incidents remain in the history.</AlertDialog.Description>
        {error && <ErrorState message={error} />}
        <div className="dialog-actions"><AlertDialog.Cancel asChild><Button disabled={pending}>Cancel</Button></AlertDialog.Cancel><Button variant="danger" disabled={pending} onClick={() => void deleteMonitor()}>{pending ? "Deleting…" : "Delete monitor"}</Button></div>
      </AlertDialog.Content></AlertDialog.Portal>
    </AlertDialog.Root>
  </>;
}

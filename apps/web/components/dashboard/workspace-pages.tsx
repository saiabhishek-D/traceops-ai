"use client";

import { Bell, History, Moon, RefreshCw, Sun } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { monitoringClient, resetDemoWorkspace } from "../../lib/monitoring/client";
import { dateLabel } from "../../lib/monitoring/format";
import type { Workspace } from "../../lib/monitoring/types";
import { Button } from "../ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "../ui/dialog";
import { Badge, Empty, ErrorState, PageHeader, Skeleton } from "./common";
import { Anomalies, Incidents } from "./incidents";
import type { Section } from "./navigation";
import { Overview } from "./overview";
import { Services } from "./services";
import { ApiIndicator } from "./shell";
import { SignIn } from "./sign-in";
import { useWorkspace } from "./workspace";

function Alerts({ workspace }: { workspace: Workspace }) {
  const { setWorkspace } = useWorkspace();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [error, setError] = useState("");
  const unread = workspace.notices.some((notice) => !notice.read);
  const notices = workspace.notices.filter((notice) => !unreadOnly || !notice.read);

  async function markRead() {
    setError("");
    try { setWorkspace(await monitoringClient.readNotices()); }
    catch { setError("Alert state could not be saved."); }
  }

  return <>
    <PageHeader title="Alerts" description={workspace.source === "demo" ? "Review demo notifications." : "Review persistent incident notifications."}
      actions={<Button onClick={() => void markRead()} disabled={!unread}>Mark all as read</Button>} />
    {error && <ErrorState message={error} />}
    <section className="panel simple-list">
      <div className="card-header"><h2>Notifications</h2><label className="checkbox-label"><input type="checkbox" checked={unreadOnly} onChange={(event) => setUnreadOnly(event.target.checked)} />Unread only</label></div>
      {!notices.length ? <Empty title="No alerts" message="There are no notifications matching this view." /> : notices.map((notice) => <div className="log-row" key={notice.id}>
        <span className="service-glyph"><Bell size={17} /></span><div><strong>{notice.title}</strong><p>{notice.detail}</p><small>{dateLabel(notice.at)}</small></div><Badge label={notice.read ? "Read" : "Unread"} tone={notice.read ? "neutral" : "info"} />
      </div>)}
    </section>
  </>;
}

function ActivityLog({ workspace }: { workspace: Workspace }) {
  const [category, setCategory] = useState("All activity");
  const activity = workspace.activity.filter((event) => category === "All activity" || category === event.category);
  return <>
    <PageHeader title="Activity Logs" description={workspace.source === "demo" ? "Review changes and simulated system events." : "Review monitor changes and incident transitions."}
      actions={<label className="inline-field"><select aria-label="Filter activity by category" value={category} onChange={(event) => setCategory(event.target.value)}>
        {["All activity", "Monitor", "Incident", "System"].map((item) => <option key={item}>{item}</option>)}</select></label>} />
    <section className="panel simple-list"><div className="card-header"><h2>Workspace activity</h2></div>
      {!activity.length ? <Empty title="No matching activity" message="Choose another activity category." /> : activity.map((event) => <div className="log-row" key={event.id}>
        <span className="service-glyph"><History size={17} /></span><div><strong>{event.title}</strong><small>{dateLabel(event.at)}</small></div><Badge label={event.category} />
      </div>)}
    </section>
  </>;
}

function Settings() {
  const { theme, setTheme, refresh, refreshing, workspace, signOut } = useWorkspace();
  const demo = workspace?.source === "demo";
  return <>
    <PageHeader title="Settings" description="Manage appearance and inspect the current workspace connections." />
    <div className="settings-grid">
      <section className="panel settings-card"><h2>Appearance</h2><p className="muted">Theme is saved to this browser.</p>
        <div className="detail-actions"><Button aria-pressed={theme === "light"} onClick={() => setTheme("light")}><Sun size={17} />Light</Button>
          <Button aria-pressed={theme === "dark"} onClick={() => setTheme("dark")}><Moon size={17} />Dark</Button></div>
      </section>
      <section className="panel settings-card"><h2>Data sources</h2><p className="muted">{demo ? "Monitoring data is simulated in this browser." : "Monitoring results come from the configured worker and PostgreSQL."} The API indicator reports FastAPI process liveness.</p>
        <div className="detail-actions"><ApiIndicator /><Button disabled={refreshing} onClick={() => void refresh()}><RefreshCw size={16} />Check connection</Button></div>
      </section>
      <section className="panel settings-card"><h2>Workspace profile</h2><p className="muted">{demo ? "TraceOps demo workspace" : workspace?.email}</p>
        {!demo && <div className="detail-actions"><Button onClick={() => void signOut()}>Sign out</Button></div>}
      </section>
    </div>
  </>;
}

function WorkspaceError({ message }: { message: string }) {
  const { refresh } = useWorkspace();
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);

  function reset() {
    try {
      resetDemoWorkspace();
      setOpen(false);
      void refresh();
    } catch { setFailed(true); }
  }

  return <>
    <ErrorState message={message} retry={() => void refresh()} />
    <Dialog open={open} onOpenChange={(value) => { setOpen(value); if (value) setFailed(false); }}>
      <DialogTrigger asChild><Button>Reset demo data</Button></DialogTrigger>
      <DialogContent>
        <DialogTitle className="dialog-title">Restore demo fixtures?</DialogTitle>
        <DialogDescription className="muted">This removes saved monitor edits, incident updates, and alert read states from this browser.</DialogDescription>
        {failed && <ErrorState message="Browser storage is unavailable. Check your browser settings and try again." />}
        <div className="dialog-actions"><DialogClose asChild><Button>Cancel</Button></DialogClose><Button variant="danger" onClick={reset}>Restore demo fixtures</Button></div>
      </DialogContent>
    </Dialog>
  </>;
}

export function WorkspacePage({ section }: { section: Section }) {
  const { workspace, error, refresh, mode, authRequired } = useWorkspace();
  const search = useSearchParams();
  let content;
  if (authRequired) content = <SignIn />;
  else if (!workspace) content = error ? mode === "demo" ? <WorkspaceError message={error} /> : <ErrorState message={error} retry={() => void refresh()} /> : <Skeleton cards={6} />;
  else if (section === "settings") content = <Settings />;
  else {
    const query = search.get("query") ?? "";
    const incident = search.get("incident") ?? "";
    switch (section) {
      case "overview": content = <Overview workspace={workspace} />; break;
      case "services":
      case "monitors": content = <Services key={section + query} query={query} workspace={workspace} isMonitorView={section === "monitors"} />; break;
      case "incidents": content = <Incidents key={incident} incidentId={incident} workspace={workspace} />; break;
      case "anomalies": content = <Anomalies workspace={workspace} />; break;
      case "alerts": content = <Alerts workspace={workspace} />; break;
      case "activity": content = <ActivityLog workspace={workspace} />; break;
    }
  }
  return <>
    <div className="workspace-context"><span><i className="status-dot" />{mode === "demo" ? "Demo workspace" : mode === "live" ? "Live workspace" : "Workspace"}</span>
      {mode && <span>{mode === "demo" ? "Simulated monitoring data" : "Observed check results"}</span>}<span className="mobile-api"><ApiIndicator /></span></div>
    {error && workspace && <ErrorState message={error} retry={() => void refresh()} />}
    {content}
  </>;
}

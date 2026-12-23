import { AlertTriangle, Inbox } from "lucide-react";
import type { ReactNode } from "react";
import type { Severity, Status } from "../../lib/monitoring/types";
import { Button } from "../ui/button";

export const statusTone: Record<Status | Severity, string> = {
  Healthy: "good", Degraded: "warning", Down: "danger", Pending: "neutral",
  Critical: "danger", Warning: "warning", Informational: "info",
};

export function Badge({ label, tone = "neutral" }: { label: string; tone?: string }) {
  return <span className={"badge tone-" + tone}><i className="status-dot" />{label}</span>;
}

export function PageHeader({ title, description, actions }: { title: string; description: string; actions?: ReactNode }) {
  return <div className="page-heading"><div><h1>{title}</h1><p>{description}</p></div>{actions && <div className="page-actions">{actions}</div>}</div>;
}

export function Empty({ title, message }: { title: string; message: string }) {
  return <div className="empty-state"><Inbox size={24} /><strong>{title}</strong><p>{message}</p></div>;
}

export function ErrorState({ message, retry }: { message: string; retry?: () => void }) {
  return <div className="error-state" role="alert"><AlertTriangle size={19} /><span>{message}</span>{retry && <Button onClick={retry}>Retry</Button>}</div>;
}

export function Skeleton({ cards = 3 }: { cards?: number }) {
  return <div className="skeleton-grid" role="status" aria-label="Loading dashboard">
    {Array.from({ length: cards }, (_, index) => <div key={index} className="skeleton" />)}
  </div>;
}

from datetime import datetime

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Activity, Check, Incident, IncidentEvent, Monitor, Notification


def incident_title(incident: Incident, monitor: Monitor) -> str:
    return f"{monitor.name} {'is failing health checks' if incident.kind == 'availability' else 'has elevated latency'}"


def record_transition(db: Session, monitor: Monitor, incident: Incident, check_id: int, kind: str, timestamp: datetime, detail: str) -> None:
    entry = IncidentEvent(
        monitor_id=monitor.id, incident_id=incident.id, check_result_id=check_id,
        kind=kind, created_at=timestamp, evidence={"detail": detail},
    )
    db.add(entry)
    db.flush()
    title = f"{kind.capitalize()} incident for {monitor.name}"
    db.add_all([
        Activity(owner_id=monitor.owner_id, category="Incident", title=title, created_at=timestamp),
        Notification(owner_id=monitor.owner_id, event_id=entry.id, title=title, detail=detail, created_at=timestamp),
    ])


def update_automatic(
    db: Session, monitor: Monitor, check: Check, recent: list[Check],
    anomaly_detail: str | None, consecutive_anomalies: int,
) -> None:
    if check.outcome == "blocked":
        return
    availability_failure = len(recent) >= 3 and all(item.outcome != "ok" for item in recent[:3])
    availability_recovery = len(recent) >= 2 and all(item.outcome == "ok" for item in recent[:2])
    for kind, should_open, recovery, severity in [
        ("availability", availability_failure, availability_recovery, "Critical"),
        ("latency", consecutive_anomalies >= 2, availability_recovery and consecutive_anomalies == 0, "Warning"),
    ]:
        current = db.scalar(select(Incident).where(
            Incident.monitor_id == monitor.id, Incident.kind == kind, Incident.resolved_at.is_(None),
        ))
        if current and recovery:
            current.resolved_at = check.checked_at
            note = "Two consecutive healthy checks." if kind == "availability" else "Two consecutive successful checks returned to baseline."
            record_transition(db, monitor, current, check.id, "resolved", check.checked_at, note)
        elif not current and should_open:
            current = Incident(monitor_id=monitor.id, kind=kind, severity=severity, opened_at=check.checked_at)
            db.add(current)
            db.flush()
            note = ("Three consecutive failed probes. Latest outcome: " + check.outcome
                    if kind == "availability" else anomaly_detail or "Two consecutive latency anomalies.")
            record_transition(db, monitor, current, check.id, "opened", check.checked_at, note)

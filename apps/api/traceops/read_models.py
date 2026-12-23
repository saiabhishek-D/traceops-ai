from datetime import timedelta
from typing import Literal

from sqlalchemy import Integer, cast, extract, func, or_, select
from sqlalchemy.orm import Session

from .config import settings
from .db import now
from .incidents import incident_title
from .models import Activity, Anomaly, Check, Incident, IncidentEvent, Monitor, Notification, User
from .schemas import (
    ActivityView, AnomalyView, IncidentView, MetricView, MonitorView, NoticeView, SummaryView,
    TelemetryView, TimelineView, WorkspaceView,
)


def percentage(success: int, attempts: int) -> float | None:
    return round(100 * success / attempts, 2) if attempts else None


def workspace(db: Session, user: User) -> WorkspaceView:
    monitor_rows = db.scalars(select(Monitor).where(
        Monitor.owner_id == user.id, Monitor.archived_at.is_(None),
    ).order_by(Monitor.id)).all()
    ids = [monitor.id for monitor in monitor_rows]
    latest = db.scalars(select(Check).join(Monitor).where(
        Check.monitor_id.in_(ids), Check.source == "probe",
        or_(Monitor.target_changed_at.is_(None), Check.checked_at >= Monitor.target_changed_at),
    ).distinct(Check.monitor_id).order_by(Check.monitor_id, Check.checked_at.desc(), Check.id.desc())).all()
    latest_by_id = {check.monitor_id: check for check in latest}
    daily = db.execute(select(
        Check.monitor_id, func.count().filter(Check.outcome == "ok"), func.count(),
    ).join(Monitor).where(
        Check.monitor_id.in_(ids), Check.source == "probe", Check.outcome != "blocked",
        Check.checked_at >= now() - timedelta(days=1),
        or_(Monitor.target_changed_at.is_(None), Check.checked_at >= Monitor.target_changed_at),
    ).group_by(Check.monitor_id)).all()
    uptime_by_id = {mid: percentage(successes, total) for mid, successes, total in daily}
    degraded = set(db.scalars(select(Incident.monitor_id).where(
        Incident.monitor_id.in_(ids), Incident.kind == "latency", Incident.resolved_at.is_(None),
    )))
    monitors = []
    observed_at = now()
    for monitor in monitor_rows:
        check = latest_by_id.get(monitor.id)
        status = "Pending"
        stale = bool(check and monitor.enabled and observed_at - check.checked_at > timedelta(seconds=monitor.interval_seconds * 2 + 15))
        if check and monitor.enabled and not stale:
            if check.outcome == "ok":
                status = "Degraded" if monitor.id in degraded else "Healthy"
            else:
                status = "Degraded" if check.outcome == "blocked" else "Down"
        monitors.append(MonitorView(
            id=str(monitor.id), name=monitor.name, endpoint=monitor.target_url,
            intervalSeconds=monitor.interval_seconds, timeoutMs=monitor.timeout_ms, enabled=monitor.enabled,
            status=status, httpStatus=check.status_code if check else None,
            latency=check.latency_ms if check else None, uptime=uptime_by_id.get(monitor.id),
            checkedAt=check.checked_at if check else None,
            outcome=check.outcome if check else None, stale=stale,
        ))

    incident_rows = db.execute(select(Incident, Monitor).join(Monitor).where(
        Monitor.owner_id == user.id,
    ).order_by(Incident.resolved_at.is_not(None), Incident.opened_at.desc()).limit(100)).all()
    events = db.scalars(select(IncidentEvent).where(
        IncidentEvent.incident_id.in_([record.id for record, _ in incident_rows]),
    ).order_by(IncidentEvent.created_at, IncidentEvent.id)).all()
    timelines: dict[int, list[TimelineView]] = {}
    for event in events:
        timelines.setdefault(event.incident_id, []).append(TimelineView(
            title=event.kind.capitalize(), at=event.created_at, detail=str(event.evidence.get("detail", "")),
        ))
    incidents = []
    for incident, monitor in incident_rows:
        timeline = timelines.get(incident.id, [])
        incidents.append(IncidentView(
            id=str(incident.id), title=incident_title(incident, monitor), service=monitor.name,
            severity=incident.severity, status="Resolved" if incident.resolved_at else "Monitoring" if incident.acknowledged_at else "Investigating",
            detectedAt=incident.opened_at, detail=timeline[0].detail if timeline else "Incident opened by the monitoring worker.",
            timeline=timeline,
        ))
    anomalies = db.execute(select(Anomaly, Monitor.name).join(Monitor).where(
        Monitor.owner_id == user.id,
    ).order_by(Anomaly.detected_at.desc()).limit(100))
    notices = db.scalars(select(Notification).where(Notification.owner_id == user.id)
                         .order_by(Notification.read_at.is_not(None), Notification.created_at.desc()).limit(100))
    activity = db.scalars(select(Activity).where(Activity.owner_id == user.id).order_by(Activity.created_at.desc(), Activity.id.desc()).limit(100))
    return WorkspaceView(
        email=user.email, demoEnabled=bool(settings().demo_probe_url), monitors=monitors, incidents=incidents,
        anomalies=[AnomalyView(
            id=str(row.id), service=name, title="Elevated response time", at=row.detected_at,
            score=row.score, method=row.method, historySize=row.history_size, seededHistory=row.seeded_history,
            expected=row.expected_ms, actual=row.actual_ms, explanation=row.explanation,
        ) for row, name in anomalies],
        notices=[NoticeView(id=str(item.id), title=item.title, detail=item.detail, at=item.created_at, read=item.read_at is not None) for item in notices],
        activity=[ActivityView(id=str(item.id), category=item.category, title=item.title, at=item.created_at) for item in activity],
    )


Range = Literal["1h", "24h", "7d", "30d"]
windows: dict[Range, tuple[int, int]] = {"1h": (3600, 12), "24h": (86400, 24), "7d": (604800, 28), "30d": (2592000, 30)}


def telemetry(db: Session, owner_id: int, window: Range) -> TelemetryView:
    seconds, count = windows[window]
    width = seconds // count
    end = now().replace(microsecond=0)
    start = end - timedelta(seconds=2 * seconds)
    current_start = end - timedelta(seconds=seconds)
    bucket = cast(func.floor(extract("epoch", Check.checked_at - start) / width), Integer)
    good = func.count().filter(Check.outcome == "ok")
    latency = func.coalesce(func.sum(Check.latency_ms).filter(Check.outcome == "ok"), 0)
    rows = db.execute(select(bucket.label("bucket"), func.count(), good, latency).join(Monitor).where(
        Monitor.owner_id == owner_id, Check.source == "probe", Check.outcome != "blocked",
        Check.checked_at >= start, Check.checked_at < end,
    ).group_by(bucket)).all()
    by_bucket = {key: (total, success, latency_sum) for key, total, success, latency_sum in rows}

    anomaly_bucket = cast(func.floor(extract("epoch", Anomaly.detected_at - current_start) / width), Integer)
    anomaly_counts = dict(db.execute(select(anomaly_bucket, func.count()).join(Monitor).where(
        Monitor.owner_id == owner_id, Anomaly.detected_at >= current_start, Anomaly.detected_at < end,
    ).group_by(anomaly_bucket)).all())

    def summary(data) -> SummaryView:
        total, success, elapsed = data
        return SummaryView(latency=round(elapsed / success, 1) if success else None, uptime=percentage(success, total), failures=total - success)

    def combined(offset: int) -> SummaryView:
        samples = [value for key, value in by_bucket.items() if offset <= key < offset + count]
        return summary([sum(sample[index] for sample in samples) for index in range(3)])

    points = []
    for index in range(count):
        value = summary(by_bucket.get(count + index, (0, 0, 0)))
        points.append(MetricView(
            at=current_start + timedelta(seconds=(index + 1) * width), latency=value.latency,
            uptime=value.uptime, success=value.uptime, error=None if value.uptime is None else round(100 - value.uptime, 2),
            anomalies=anomaly_counts.get(index, 0),
        ))
    return TelemetryView(points=points, current=combined(count), previous=combined(0), endsAt=end)

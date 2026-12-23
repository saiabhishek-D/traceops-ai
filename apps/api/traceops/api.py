import secrets
from datetime import timedelta
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import delete, func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .config import settings
from .db import now, session
from .incidents import record_transition
from .models import Activity, Incident, IncidentEvent, LoginSession, Monitor, Notification, User
from .read_models import Range, telemetry, workspace
from .schemas import Credentials, IncidentUpdate, MonitorInput, Profile, TelemetryView, WorkspaceView
from .security import COOKIE, check_origin, digest, hasher, issue_session, signed_in, throttle, valid_password
from .targets import BlockedTarget, public_target


router = APIRouter(prefix="/v1", dependencies=[Depends(check_origin)])
DB = Annotated[Session, Depends(session)]
Account = Annotated[User, Depends(signed_in)]


@router.post("/auth/register", status_code=201, response_model=Profile, tags=["Authentication"])
def register(payload: Credentials, response: Response, db: DB):
    config = settings()
    throttle(db, payload.email)
    if (config.secure_cookie and not config.invite_code) or (
        config.invite_code and not secrets.compare_digest((payload.invite or "").encode(), config.invite_code.encode())
    ):
        raise HTTPException(403, "Registration requires an invitation")
    user = User(email=payload.email, password_hash=hasher.hash(payload.password), is_active=True, created_at=now())
    db.add(user)
    try:
        db.flush()
    except IntegrityError as exc:
        raise HTTPException(409, "Registration could not be completed") from exc
    issue_session(db, user, response)
    return Profile(email=user.email)


@router.post("/auth/login", response_model=Profile, tags=["Authentication"])
def login(payload: Credentials, response: Response, db: DB):
    throttle(db, payload.email)
    user = db.scalar(select(User).where(User.email == payload.email, User.is_active))
    if not valid_password(user.password_hash if user else None, payload.password) or not user:
        raise HTTPException(401, "Email or password is incorrect")
    issue_session(db, user, response)
    return Profile(email=user.email)


@router.post("/auth/logout", status_code=204, tags=["Authentication"])
def logout(request: Request, response: Response, db: DB):
    token = request.cookies.get(COOKIE, "")
    if 40 <= len(token) <= 64:
        db.execute(delete(LoginSession).where(LoginSession.token_digest == digest(token)))
        db.commit()
    response.delete_cookie(COOKIE, secure=settings().secure_cookie, httponly=True, samesite="strict")


@router.get("/auth/me", response_model=Profile, tags=["Authentication"])
def profile(user: Account):
    return Profile(email=user.email)


@router.get("/workspace", response_model=WorkspaceView, tags=["Workspace"])
def get_workspace(db: DB, user: Account):
    return workspace(db, user)


@router.get("/telemetry", response_model=TelemetryView, tags=["Workspace"])
def get_telemetry(db: DB, user: Account, range: Range = "24h"):
    return telemetry(db, user.id, range)


def owned_monitor(db: Session, user: User, monitor_id: int) -> Monitor:
    monitor = db.scalar(select(Monitor).where(
        Monitor.id == monitor_id, Monitor.owner_id == user.id, Monitor.archived_at.is_(None),
    ).with_for_update())
    if monitor is None:
        raise HTTPException(404, "Monitor not found")
    return monitor


def commit_monitor(db: Session, user: User, monitor: Monitor, action: str) -> WorkspaceView:
    db.add(Activity(owner_id=user.id, category="Monitor", title=f"{action} {monitor.name}", created_at=now()))
    try:
        db.commit()
    except IntegrityError as exc:
        raise HTTPException(409, "A monitor with this name already exists") from exc
    return workspace(db, user)


def endpoint(payload: MonitorInput) -> str:
    try:
        public_target(payload.endpoint, settings())
    except BlockedTarget as exc:
        raise HTTPException(422, str(exc)) from exc
    return payload.endpoint


@router.post("/monitors", response_model=WorkspaceView, status_code=201, tags=["Monitors"])
def create_monitor(payload: MonitorInput, db: DB, user: Account):
    target = endpoint(payload)
    db.scalar(select(User.id).where(User.id == user.id).with_for_update())
    count = db.scalar(select(func.count(Monitor.id)).where(Monitor.owner_id == user.id, Monitor.archived_at.is_(None)))
    if (count or 0) >= 20:
        raise HTTPException(409, "This workspace has reached its 20-monitor limit")
    timestamp = now()
    monitor = Monitor(
        owner_id=user.id, name=payload.name, target_url=target, interval_seconds=payload.intervalSeconds,
        timeout_ms=payload.timeoutMs, enabled=payload.enabled, next_check_at=timestamp, created_at=timestamp,
    )
    db.add(monitor)
    return commit_monitor(db, user, monitor, "Added")


@router.put("/monitors/{monitor_id}", response_model=WorkspaceView, tags=["Monitors"])
def edit_monitor(monitor_id: int, payload: MonitorInput, db: DB, user: Account):
    monitor = owned_monitor(db, user, monitor_id)
    target = endpoint(payload)
    if monitor.target_url != target:
        monitor.target_changed_at = now()
        for incident in db.scalars(select(Incident).where(Incident.monitor_id == monitor.id, Incident.resolved_at.is_(None))):
            resolve_incident(db, monitor, incident, "Monitor endpoint changed. Future checks use the new endpoint.")
    monitor.name = payload.name
    monitor.target_url = target
    monitor.interval_seconds = payload.intervalSeconds
    monitor.timeout_ms = payload.timeoutMs
    monitor.enabled = payload.enabled
    monitor.lease_token = None
    monitor.lease_until = None
    monitor.next_check_at = now()
    return commit_monitor(db, user, monitor, "Updated")


def resolve_incident(db: Session, monitor: Monitor, incident: Incident, note: str) -> None:
    entry = db.scalar(select(IncidentEvent).where(IncidentEvent.incident_id == incident.id, IncidentEvent.kind == "opened"))
    if entry:
        timestamp = now()
        incident.resolved_at = timestamp
        record_transition(db, monitor, incident, entry.check_result_id, "resolved", timestamp, note)


@router.delete("/monitors/{monitor_id}", response_model=WorkspaceView, tags=["Monitors"])
def delete_monitor(monitor_id: int, db: DB, user: Account):
    monitor = owned_monitor(db, user, monitor_id)
    monitor.enabled = False
    monitor.archived_at = now()
    monitor.lease_token = None
    monitor.lease_until = None
    for incident in db.scalars(select(Incident).where(Incident.monitor_id == monitor.id, Incident.resolved_at.is_(None))):
        resolve_incident(db, monitor, incident, "Monitor was archived. Historical evidence is retained.")
    return commit_monitor(db, user, monitor, "Archived")


@router.post("/monitors/{monitor_id}/check", response_model=WorkspaceView, status_code=202, tags=["Monitors"])
def check_now(monitor_id: int, db: DB, user: Account):
    monitor = owned_monitor(db, user, monitor_id)
    timestamp = now()
    if not monitor.enabled:
        raise HTTPException(409, "Enable the monitor before requesting a check")
    if monitor.lease_until and monitor.lease_until > timestamp:
        return workspace(db, user)
    if monitor.manual_requested_at and monitor.manual_requested_at > timestamp - timedelta(seconds=15):
        raise HTTPException(429, "Wait 15 seconds before queuing another check")
    monitor.next_check_at = timestamp
    monitor.manual_requested_at = timestamp
    return commit_monitor(db, user, monitor, "Queued check for")


@router.patch("/incidents/{incident_id}", response_model=WorkspaceView, tags=["Incidents"])
def update_incident(incident_id: int, payload: IncidentUpdate, db: DB, user: Account):
    monitor_id = db.scalar(select(Incident.monitor_id).join(Monitor).where(Incident.id == incident_id, Monitor.owner_id == user.id))
    if monitor_id is None:
        raise HTTPException(404, "Incident not found")
    monitor = db.scalar(select(Monitor).where(Monitor.id == monitor_id, Monitor.owner_id == user.id).with_for_update())
    incident = db.get(Incident, incident_id)
    if monitor is None or incident is None:
        raise HTTPException(404, "Incident not found")
    if not incident.resolved_at:
        if payload.status == "Resolved":
            resolve_incident(db, monitor, incident, "Resolved by a workspace user.")
        elif not incident.acknowledged_at:
            entry = db.scalar(select(IncidentEvent).where(IncidentEvent.incident_id == incident.id, IncidentEvent.kind == "opened"))
            if entry:
                timestamp = now()
                incident.acknowledged_at = timestamp
                record_transition(db, monitor, incident, entry.check_result_id, "acknowledged", timestamp, "Acknowledged by a workspace user.")
        db.commit()
    return workspace(db, user)


@router.post("/alerts/read", response_model=WorkspaceView, tags=["Alerts"])
def mark_alerts(db: DB, user: Account):
    db.execute(update(Notification).where(Notification.owner_id == user.id, Notification.read_at.is_(None)).values(read_at=now()))
    db.commit()
    return workspace(db, user)

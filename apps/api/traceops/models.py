from datetime import datetime

from sqlalchemy import BigInteger, Boolean, DateTime, Float, ForeignKey, Integer, LargeBinary, SmallInteger, Text
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    type_annotation_map = {datetime: DateTime(timezone=True)}


class User(Base):
    __tablename__ = "app_users"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    email: Mapped[str] = mapped_column(Text, unique=True)
    password_hash: Mapped[str | None]
    is_active: Mapped[bool] = mapped_column(Boolean)
    created_at: Mapped[datetime]


class LoginSession(Base):
    __tablename__ = "sessions"
    token_digest: Mapped[bytes] = mapped_column(LargeBinary, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("app_users.id", ondelete="CASCADE"))
    created_at: Mapped[datetime]
    expires_at: Mapped[datetime]


class Monitor(Base):
    __tablename__ = "monitors"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("app_users.id"))
    name: Mapped[str]
    target_url: Mapped[str]
    interval_seconds: Mapped[int]
    timeout_ms: Mapped[int]
    enabled: Mapped[bool]
    next_check_at: Mapped[datetime]
    created_at: Mapped[datetime]
    archived_at: Mapped[datetime | None]
    target_changed_at: Mapped[datetime | None]
    lease_token: Mapped[str | None]
    lease_until: Mapped[datetime | None]
    manual_requested_at: Mapped[datetime | None]


class Check(Base):
    __tablename__ = "check_results"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    monitor_id: Mapped[int] = mapped_column(ForeignKey("monitors.id"))
    scheduled_at: Mapped[datetime]
    checked_at: Mapped[datetime]
    latency_ms: Mapped[int]
    status_code: Mapped[int | None] = mapped_column(SmallInteger)
    outcome: Mapped[str]
    source: Mapped[str]


class Incident(Base):
    __tablename__ = "incidents"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    monitor_id: Mapped[int] = mapped_column(ForeignKey("monitors.id"))
    kind: Mapped[str]
    severity: Mapped[str]
    opened_at: Mapped[datetime]
    resolved_at: Mapped[datetime | None]
    acknowledged_at: Mapped[datetime | None]


class IncidentEvent(Base):
    __tablename__ = "incident_events"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    monitor_id: Mapped[int] = mapped_column(ForeignKey("monitors.id"))
    incident_id: Mapped[int] = mapped_column(ForeignKey("incidents.id"))
    check_result_id: Mapped[int] = mapped_column(ForeignKey("check_results.id"))
    kind: Mapped[str]
    created_at: Mapped[datetime]
    evidence: Mapped[dict] = mapped_column(JSONB)


class Anomaly(Base):
    __tablename__ = "anomaly_events"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    monitor_id: Mapped[int] = mapped_column(ForeignKey("monitors.id"))
    check_result_id: Mapped[int] = mapped_column(ForeignKey("check_results.id"), unique=True)
    detected_at: Mapped[datetime]
    method: Mapped[str]
    score: Mapped[float] = mapped_column(Float)
    expected_ms: Mapped[int]
    actual_ms: Mapped[int]
    history_size: Mapped[int]
    seeded_history: Mapped[int]
    explanation: Mapped[str]


class Notification(Base):
    __tablename__ = "notifications"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("app_users.id"))
    event_id: Mapped[int] = mapped_column(ForeignKey("incident_events.id"), unique=True)
    title: Mapped[str]
    detail: Mapped[str]
    created_at: Mapped[datetime]
    read_at: Mapped[datetime | None]


class Activity(Base):
    __tablename__ = "activity_log"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    owner_id: Mapped[int] = mapped_column(ForeignKey("app_users.id"))
    category: Mapped[str]
    title: Mapped[str]
    created_at: Mapped[datetime]


class RateBucket(Base):
    __tablename__ = "auth_rate_buckets"
    scope: Mapped[str] = mapped_column(Text, primary_key=True)
    bucket: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    attempts: Mapped[int] = mapped_column(Integer)

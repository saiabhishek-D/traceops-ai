from datetime import datetime
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=False)


class Credentials(Input):
    email: str = Field(max_length=254)
    password: str = Field(min_length=12, max_length=128)
    invite: str | None = Field(default=None, max_length=256)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: str) -> str:
        value = value.strip().lower()
        local, separator, hostname = value.rpartition("@")
        if not separator or not local or not hostname or "." not in hostname or "@" in local or any(c.isspace() for c in value):
            raise ValueError("Enter a valid email address")
        return value


class Profile(BaseModel):
    email: str


class MonitorInput(Input):
    name: str = Field(min_length=1, max_length=100)
    endpoint: str = Field(min_length=1, max_length=2048)
    intervalSeconds: int = Field(default=60, ge=30, le=3600)
    timeoutMs: int = Field(default=3000, ge=250, le=10000)
    enabled: bool = True

    @field_validator("name", "endpoint", mode="before")
    @classmethod
    def trim(cls, value):
        return value.strip() if isinstance(value, str) else value


class MonitorView(BaseModel):
    id: str
    name: str
    endpoint: str
    intervalSeconds: int
    timeoutMs: int
    enabled: bool
    status: Literal["Healthy", "Degraded", "Down", "Pending"]
    httpStatus: int | None
    latency: int | None
    uptime: float | None
    checkedAt: datetime | None
    outcome: Literal["ok", "http_error", "timeout", "network_error", "blocked"] | None
    stale: bool


class IncidentUpdate(Input):
    status: Literal["Monitoring", "Resolved"]


class TimelineView(BaseModel):
    at: datetime
    title: str
    detail: str


class IncidentView(BaseModel):
    id: str
    title: str
    service: str
    severity: Literal["Critical", "Warning", "Informational"]
    status: Literal["Investigating", "Monitoring", "Resolved"]
    detectedAt: datetime
    detail: str
    timeline: list[TimelineView]


class AnomalyView(BaseModel):
    id: str
    service: str
    title: str
    at: datetime
    score: float
    method: Literal["isolation_forest", "mad"]
    historySize: int
    seededHistory: int
    expected: int
    actual: int
    explanation: str


class ActivityView(BaseModel):
    id: str
    category: Literal["Monitor", "Incident", "System"]
    title: str
    at: datetime


class NoticeView(BaseModel):
    id: str
    title: str
    detail: str
    at: datetime
    read: bool


class WorkspaceView(BaseModel):
    source: Literal["live"] = "live"
    email: str
    demoEnabled: bool
    monitors: list[MonitorView]
    incidents: list[IncidentView]
    anomalies: list[AnomalyView]
    activity: list[ActivityView]
    notices: list[NoticeView]


class SummaryView(BaseModel):
    latency: float | None
    uptime: float | None
    failures: int


class MetricView(BaseModel):
    at: datetime
    latency: float | None
    uptime: float | None
    success: float | None
    error: float | None
    anomalies: int


class TelemetryView(BaseModel):
    points: list[MetricView]
    current: SummaryView
    previous: SummaryView
    endsAt: datetime

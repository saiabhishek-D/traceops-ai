from datetime import timedelta
from os import environ

import pytest
from alembic import command
from alembic.config import Config
from fastapi.testclient import TestClient
from sqlalchemy import select, text
from sqlalchemy.orm import Session

from traceops.config import settings
from traceops.db import database_url, engine, now
from traceops.detection import Detector
from traceops.main import app
from traceops.models import Check, Incident, LoginSession, Monitor
from traceops.probe import Probe
from traceops.seed_baseline import seed
from traceops.worker import claim_due, persist


ORIGIN = {"Origin": "http://localhost:3000"}
SYNTHETIC_PASSWORD = "synthetic test password only"
CREDENTIALS = {"email": "first@example.test", "password": SYNTHETIC_PASSWORD}
MONITOR = {"name": "Controlled target", "endpoint": "demo://probe", "intervalSeconds": 30, "timeoutMs": 2000}


@pytest.fixture
def database(monkeypatch):
    url = environ.get("TRACEOPS_TEST_DATABASE_URL")
    if not url:
        pytest.skip("Set TRACEOPS_TEST_DATABASE_URL to run isolated PostgreSQL integration tests")
    monkeypatch.setenv("DATABASE_URL", url)
    monkeypatch.setenv("TRACEOPS_APP_ORIGIN", "http://localhost:3000")
    monkeypatch.setenv("TRACEOPS_DEMO_PROBE_URL", "http://127.0.0.1:8001/managed")
    monkeypatch.delenv("TRACEOPS_INVITE_CODE", raising=False)
    settings.cache_clear()
    engine.cache_clear()
    assert (database_url().database or "").endswith("_test"), "Tests require a disposable database ending in _test"
    command.upgrade(Config("alembic.ini"), "head")
    with engine().begin() as db:
        db.execute(text("TRUNCATE auth_rate_buckets, app_users RESTART IDENTITY CASCADE"))
    yield
    engine().dispose()
    engine.cache_clear()
    settings.cache_clear()


def register(client, email=CREDENTIALS["email"]):
    return client.post("/v1/auth/register", headers=ORIGIN, json={**CREDENTIALS, "email": email})


def test_sessions_origin_and_monitor_isolation(database):
    with TestClient(app) as first, TestClient(app) as second:
        assert first.get("/readyz").status_code == 200
        assert first.get("/v1/workspace").status_code == 401
        assert first.post("/v1/auth/register", json=CREDENTIALS).status_code == 403
        created = register(first)
        assert created.status_code == 201, created.text
        assert "httponly" in created.headers["set-cookie"].lower()
        assert "samesite=strict" in created.headers["set-cookie"].lower()
        assert register(second, "second@example.test").status_code == 201
        row = first.post("/v1/monitors", json=MONITOR, headers=ORIGIN)
        assert row.status_code == 201, row.text
        monitor_id = row.json()["monitors"][0]["id"]
        path = "/v1/monitors/" + monitor_id
        assert second.get("/v1/workspace").json()["monitors"] == []
        assert second.put(path, json=MONITOR, headers=ORIGIN).status_code == 404
        assert second.delete(path, headers=ORIGIN).status_code == 404
        changed = first.put(path, json={**MONITOR, "name": "Updated target"}, headers=ORIGIN)
        assert changed.json()["monitors"][0]["name"] == "Updated target"
        assert first.post("/v1/monitors", json={**MONITOR, "endpoint": "http://localhost"}, headers=ORIGIN).status_code == 422
        assert first.post("/v1/monitors", json={**MONITOR, "name": "updated target"}, headers=ORIGIN).status_code == 409
        assert first.delete(path, headers=ORIGIN).json()["monitors"] == []
        original_token = first.cookies["traceops_session"]
        assert first.post("/v1/auth/logout", headers=ORIGIN).status_code == 204
        first.cookies.set("traceops_session", original_token)
        assert first.get("/v1/auth/me").status_code == 401
        assert first.post("/v1/auth/login", headers=ORIGIN, json=CREDENTIALS).status_code == 200
        with Session(engine()) as db:
            assert all(row.token_digest != original_token.encode() for row in db.scalars(select(LoginSession)))


def test_worker_persistence_anomaly_incidents_and_recovery(database):
    detector = Detector()
    with TestClient(app) as client:
        assert register(client).status_code == 201
        opened = client.post("/v1/monitors", json=MONITOR, headers=ORIGIN)
        assert opened.status_code == 201, opened.text
        monitor_id = int(opened.json()["monitors"][0]["id"])
        assert seed(CREDENTIALS["email"]) == 80
        assert seed(CREDENTIALS["email"]) == 0

        def run(result):
            with Session(engine()) as db, db.begin():
                monitor = db.get(Monitor, monitor_id)
                monitor.next_check_at = now() - timedelta(milliseconds=10)
            claim, = claim_due(1)
            assert claim_due(1) == []
            assert persist(claim, result, detector)
            assert not persist(claim, result, detector)

        for outcome in [Probe("ok", 1500, 200), Probe("ok", 1450, 200)]:
            run(outcome)
        snapshot = client.get("/v1/workspace").json()
        assert len(snapshot["anomalies"]) == 2
        assert all(event["method"] == "isolation_forest" and event["seededHistory"] == 80 for event in snapshot["anomalies"])
        assert len(snapshot["incidents"]) == 1 and snapshot["incidents"][0]["severity"] == "Warning"
        incident_id = snapshot["incidents"][0]["id"]
        ack = client.patch("/v1/incidents/" + incident_id, json={"status": "Monitoring"}, headers=ORIGIN)
        assert ack.json()["incidents"][0]["status"] == "Monitoring"
        for outcome in [Probe("http_error", 50, 500), Probe("timeout", 2000), Probe("http_error", 55, 500), Probe("http_error", 56, 500)]:
            run(outcome)
        snapshot = client.get("/v1/workspace").json()
        assert len(snapshot["incidents"]) == 2
        assert sum(incident["severity"] == "Critical" for incident in snapshot["incidents"]) == 1
        run(Probe("ok", 82, 200))
        run(Probe("ok", 90, 200))
        snapshot = client.get("/v1/workspace").json()
        assert all(incident["status"] == "Resolved" for incident in snapshot["incidents"])
        assert snapshot["monitors"][0]["status"] == "Healthy"
        assert len(snapshot["notices"]) == 5
        assert all(item["read"] for item in client.post("/v1/alerts/read", headers=ORIGIN).json()["notices"])
        with Session(engine()) as db, db.begin():
            # Shift samples away from the API's half-open boundary.
            for check in db.scalars(select(Check).where(Check.source == "probe")):
                check.checked_at -= timedelta(seconds=2)
        report = client.get("/v1/telemetry?range=1h")
        assert report.status_code == 200, report.text
        assert report.json()["current"]["failures"] == 4
        assert report.json()["current"]["uptime"] == 50

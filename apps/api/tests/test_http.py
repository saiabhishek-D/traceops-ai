import pytest
from fastapi.testclient import TestClient

from traceops.demo import app as demo_app
from traceops.main import app as control_app


def test_control_api_liveness_and_demo_isolation():
    with TestClient(control_app) as client:
        health = client.get("/healthz")
        assert health.status_code == 200
        assert health.json() == {"status": "ok"}
        assert client.get("/probe").status_code == 404


@pytest.mark.parametrize(
    ("scenario", "status_code", "status"),
    [("healthy", 200, "ok"), ("slow", 200, "ok"), ("failure", 503, "unavailable")],
)
def test_probe_scenarios(scenario, status_code, status):
    with TestClient(demo_app) as client:
        response = client.get("/probe", params={"scenario": scenario})

    assert response.status_code == status_code
    assert response.json() == {"scenario": scenario, "status": status}


def test_probe_defaults_to_healthy_and_rejects_unknown_scenarios():
    with TestClient(demo_app) as client:
        assert client.get("/probe").json() == {"scenario": "healthy", "status": "ok"}
        assert client.get("/probe", params={"scenario": "unknown"}).status_code == 422

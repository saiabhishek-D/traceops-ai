"""Exercise a disposable local stack through the same-origin browser API."""
import argparse
import http.cookiejar
import json
import os
from pathlib import Path
import secrets
import subprocess
import time
from urllib.error import HTTPError
from urllib.request import HTTPCookieProcessor, Request, build_opener


def run(web: str, demo: str, token: str, native: bool) -> None:
    origin = web.rstrip("/")
    browser = build_opener(HTTPCookieProcessor(http.cookiejar.CookieJar()))
    root = Path(__file__).resolve().parents[1]

    def send(url, method="GET", payload=None, headers=None):
        values = {"Origin": origin, "Accept": "application/json", **(headers or {})}
        body = json.dumps(payload).encode() if payload is not None else None
        if body is not None:
            values["Content-Type"] = "application/json"
        try:
            with browser.open(Request(url, data=body, headers=values, method=method), timeout=12) as response:
                return response.status, json.loads(response.read()) if response.status != 204 else None
        except HTTPError as error:
            return error.code, json.loads(error.read())

    def api(path, method="GET", payload=None, expected=200):
        code, data = send(origin + "/api/backend/" + path, method, payload)
        if code != expected:
            raise AssertionError(f"{method} {path} returned {code}: {data}")
        return data

    def mode(value):
        code, result = send(demo + "/scenario", "PUT", {"mode": value}, {"Authorization": "Bearer " + token})
        assert code == 200 and result["mode"] == value

    def wait_check(monitor_id, old_value, predicate, timeout=35):
        deadline = time.monotonic() + timeout
        while time.monotonic() < deadline:
            snapshot = api("workspace")
            row = next(item for item in snapshot["monitors"] if item["id"] == monitor_id)
            if row["checkedAt"] and row["checkedAt"] != old_value and predicate(row):
                return row
            time.sleep(0.5)
        raise AssertionError("Timed out waiting for a matching persisted health check")

    def queue(monitor_id):
        limit = time.monotonic() + 24
        while time.monotonic() < limit:
            status, data = send(origin + "/api/backend/monitors/" + monitor_id + "/check", "POST")
            if status == 202:
                return
            if status != 429:
                raise AssertionError(f"Check request returned {status}: {data}")
            time.sleep(1)
        raise AssertionError("Manual check cooldown did not clear")

    mode("normal")
    code, runtime = send(origin + "/api/mode")
    assert code == 200 and runtime["mode"] == "live"
    api("workspace", expected=401)
    email = "workflow-" + secrets.token_hex(6) + "@example.test"
    password = secrets.token_urlsafe(24)
    api("auth/register", "POST", {"email": email, "password": password, "invite": os.environ.get("TRACEOPS_INVITE_CODE")}, 201)
    assert api("auth/me")["email"] == email
    monitor = api("monitors", "POST", {
        "name": "Controlled workflow probe", "endpoint": "demo://probe", "intervalSeconds": 30, "timeoutMs": 2000,
    }, 201)["monitors"][0]
    monitor_id = monitor["id"]
    last = wait_check(monitor_id, None, lambda row: row["httpStatus"] == 200)["checkedAt"]
    if native:
        subprocess.run([os.sys.executable, "-m", "traceops.seed_baseline", email], cwd=root / "apps/api", check=True)
    else:
        subprocess.run(["docker", "compose", "exec", "-T", "worker", "python", "-m", "traceops.seed_baseline", email], cwd=root, check=True)

    try:
        for value, status, count in [("spike", 200, 2), ("error", 500, 3), ("downtime", None, 1), ("normal", 200, 2)]:
            mode(value)
            for _ in range(count):
                queue(monitor_id)
                last = wait_check(
                    monitor_id, last,
                    lambda row: row["httpStatus"] == status and (status is not None or row["outcome"] == "timeout"),
                )["checkedAt"]
            snapshot = api("workspace")
            if value == "spike":
                assert len(snapshot["anomalies"]) >= 2 and any(
                    signal["method"] == "isolation_forest" and signal["seededHistory"] == 80 for signal in snapshot["anomalies"]
                )
                active = [item for item in snapshot["incidents"] if item["status"] != "Resolved"]
                assert len(active) == 1 and active[0]["severity"] == "Warning"
            if value == "error":
                assert sum(item["severity"] == "Critical" for item in snapshot["incidents"]) == 1
            print(f"Verified {value} scenario through the worker and workspace API", flush=True)
        assert len(snapshot["incidents"]) == 2 and all(item["status"] == "Resolved" for item in snapshot["incidents"])
        assert len(snapshot["notices"]) == 4
        report = api("telemetry?range=1h")["current"]
        assert report["failures"] >= 4 and 0 < report["uptime"] < 100
        assert all(item["read"] for item in api("alerts/read", "POST")["notices"])
        api("monitors/" + monitor_id, "DELETE")
        api("auth/logout", "POST", expected=204)
        api("workspace", expected=401)
        print("Verified scoped sessions, monitor scheduling, Isolation Forest, incident recovery, and alerts.", flush=True)
    finally:
        mode("normal")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--web", default="http://localhost:3000")
    parser.add_argument("--demo", default="http://127.0.0.1:8001")
    parser.add_argument("--native", action="store_true")
    arguments = parser.parse_args()
    run(arguments.web, arguments.demo, os.environ["TRACEOPS_DEMO_TOKEN"], arguments.native)

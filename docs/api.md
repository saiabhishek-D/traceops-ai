# API reference

Open `http://localhost:8000/docs` for generated Swagger UI or `/openapi.json` for the OpenAPI contract. The Vercel service binding keeps FastAPI private in production. The browser uses only the supported `/api/backend/*` same-origin relay paths.

| Method | FastAPI route | Behavior |
| --- | --- | --- |
| GET | `/healthz`, `/readyz` | Process liveness and database schema readiness |
| POST | `/v1/auth/register`, `/v1/auth/login` | Validate credentials and set the session cookie |
| GET | `/v1/auth/me` | Return the signed-in account |
| POST | `/v1/auth/logout` | Revoke the session and clear the cookie |
| GET | `/v1/workspace` | Read scoped monitors, incidents, anomalies, notifications, and activity |
| GET | `/v1/telemetry?range=24h` | Return chart samples plus current and previous window summaries |
| POST | `/v1/monitors` | Create a monitor |
| PUT | `/v1/monitors/{id}` | Update endpoint, timing or enabled state |
| DELETE | `/v1/monitors/{id}` | Archive a monitor and retain historical evidence |
| POST | `/v1/monitors/{id}/check` | Queue an asynchronous check |
| PATCH | `/v1/incidents/{id}` | Acknowledge with `Monitoring` or mark `Resolved` |
| POST | `/v1/alerts/read` | Mark the current user's notifications read |

Monitor input includes `name`, `endpoint`, `intervalSeconds`, `timeoutMs`, and `enabled`. Intervals accept 30–3600 seconds. Timeouts accept 250–10000 milliseconds. Mutations require the configured application Origin and a valid session where applicable. Authentication returns a cookie rather than a browser-readable token.

Editing a monitor preserves its due slot. The worker discards an in-flight result if the endpoint or timeout has changed before completion. A manual check queues work asynchronously and is subject to a 15-second per-monitor cooldown.

Errors use `{"error":{"code":"…","message":"…"}}` with optional validation `fields`. Owner-scoped resources return 404 to other users. Unauthenticated requests return 401. A request may return 429 when throttled. A telemetry point without observations contains null rates and latency.

# TraceOps AI architecture

## Runtime

```mermaid
flowchart LR
    Browser -->|"HTTPS, session cookie"| Next["Next.js dashboard and API relay"]
    Next -->|"Same-origin API / private service binding"| API["FastAPI control service"]
    API --> PG[("PostgreSQL")]
    Worker["Async monitoring worker"] -->|"Leases, results, incidents"| PG
    Worker --> Policy["Approved DNS hosts and pinned public IPs"]
    Policy --> Target["HTTPS API target"]
    Worker --> ML["Isolation Forest and MAD"]
    Worker -. "Opt-in development target" .-> Demo["Controlled simulator"]
```

The API owns authentication and workspace boundaries. The worker owns network probes. The live browser sends poll requests to Next.js and receives only account-scoped snapshots. The public `/demo` route uses a fixture adapter in browser storage. Demo workspace reads, writes and refreshes use that adapter without requests to the control API or monitoring targets.

## Database

```mermaid
erDiagram
    APP_USERS ||--o{ SESSIONS : owns
    APP_USERS ||--o{ MONITORS : configures
    APP_USERS ||--o{ ACTIVITY_LOG : records
    APP_USERS ||--o{ NOTIFICATIONS : receives
    MONITORS ||--o{ CHECK_RESULTS : collects
    MONITORS ||--o{ INCIDENTS : affects
    MONITORS ||--o{ ANOMALY_EVENTS : detects
    CHECK_RESULTS ||--o| ANOMALY_EVENTS : scores
    CHECK_RESULTS ||--o{ INCIDENT_EVENTS : supports
    INCIDENTS ||--o{ INCIDENT_EVENTS : changes
    INCIDENT_EVENTS ||--o| NOTIFICATIONS : emits
```

`auth_rate_buckets` is independent and stores short-lived counters. Alembic serializes migrations with a transaction-scoped advisory lock. Relations and unique constraints enforce one check per monitor and scheduled slot, one open incident per monitor and kind, and one notification per incident event. Composite foreign keys enforce that checks and incident evidence refer to the same monitor.

## Probe lifecycle

Workers claim due rows with `FOR UPDATE SKIP LOCKED` and write lease tokens. HTTP work runs outside the database transaction. The commit verifies lease ownership, slot, enablement, target revision and timeout. When a configuration change makes a probe obsolete, the worker discards it and advances the schedule. Edits preserve active leases and scheduled slots. A lost lease can cause a repeated network request. Database constraints and lease validation prevent a duplicate stored result.

HTTPS targets require an exact approved DNS hostname on port 443. The worker validates DNS results, pins the selected public address, preserves the intended Host and TLS name, and rejects redirects. Pinned connections are kept independent across targets. The simulator alias resolves to a fixed operator-configured endpoint. The worker evaluates response headers and discards response bodies.

## Detection and incident rules

The worker considers up to 192 recent non-blocked checks. Features are log-transformed latency and a rolling error share. The per-target Isolation Forest trains after 50 successful samples and caches the model for five minutes. The median and median absolute deviation provide a fallback after eight successful samples. A finding records the method, score, expected and actual latency, and how many baseline samples were seeded.

A frozen synthetic baseline and forward holdout compared the combined detector with cold-start MAD. Both configurations detected 10 of 12 injected spikes and flagged none of 108 normal observations. MAD generated every finding in the combined configuration. Reproduce the experiment from `apps/api` with `python -m traceops.evaluate_detector` after installing worker dependencies. [Evaluation detail](../AUDIT_REPORT.md#machine-learning-evaluation)

Three consecutive eligible failures open an availability incident. Two consecutive flagged successful probes open a latency incident. Two eligible successful probes resolve an availability incident. Resolving a latency incident additionally requires both probes to return to baseline. Acknowledgement adds an event and does not disable automatic recovery. The explanation reports observed evidence and investigation leads.

## Security and metrics

Argon2id hashes passwords. An opaque, revocable session token is carried in an HTTP-only, SameSite cookie and stored only as a digest. HTTPS deployments mark cookies Secure and require an invitation for registration. FastAPI checks the configured browser origin for writes. The production Next.js relay forwards only the session cookie. Neither the browser nor PostgreSQL needs cross-origin CORS access in this topology.

Uptime measures successful eligible checks divided by eligible attempts. Latency uses successful probes. Policy blocks and seeded records are excluded from live uptime and latency aggregates. Failed and missing samples are distinguished from empty periods. The app does not infer downtime between probes.

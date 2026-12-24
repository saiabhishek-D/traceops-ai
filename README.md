# TraceOps AI

TraceOps AI monitors HTTP endpoints and turns repeated failures or unusual latency into incidents that operators can investigate. It brings scheduled probes, historical evidence, triage and recovery into one dashboard.

[Try the interactive demo](https://traceops-ai-gamma.vercel.app/demo) · [Live workspace](https://traceops-ai-gamma.vercel.app) · [Audit report](AUDIT_REPORT.md)

![TraceOps AI dashboard in demo mode](docs/screenshots/dashboard.png)

The screenshot shows the simulated workspace. The public demo needs no account, stores changes in the current browser, and offers a fixture reset in Settings. The invitation-based live workspace reads observed results from PostgreSQL through FastAPI.

[Mobile dashboard in dark mode](docs/screenshots/services-mobile.png)

## Features

- Account-scoped monitors with scheduled and on-demand checks.
- Availability and latency charts, per-monitor status, incident timelines, activity, and in-app alerts.
- Isolation Forest and median absolute deviation detection with evidence-based incident explanations.
- An isolated simulator for healthy responses, slow responses, HTTP 500, and timeouts.
- Compose services for Next.js, FastAPI, a dedicated monitoring worker, and PostgreSQL.

## Quick start

Copy `.env.example` to `.env`. Set `POSTGRES_PASSWORD` to a generated local password. Set `TRACEOPS_ALLOWED_HOSTS` to the comma-separated HTTPS hostnames you are authorized to monitor.

```sh
docker compose up --build -d
docker compose ps
```

Open [the dashboard](http://localhost:3000) and create a local workspace account. Use [Swagger UI](http://localhost:8000/docs) to inspect the REST API. The API also exposes `/healthz` for process liveness and `/readyz` for schema readiness.

To exercise failure and recovery on a local stack, follow the [controlled demo instructions](docs/development.md#controlled-demo).

## Architecture

Next.js provides the dashboard and same-origin API relay. FastAPI validates sessions and enforces workspace ownership. The worker claims due monitors in PostgreSQL, runs bounded asynchronous HTTPX probes, and commits the result and incident transitions together. The browser polls workspace state while its tab is visible.

```mermaid
flowchart LR
    Browser --> Web[Next.js]
    Web --> API[Private FastAPI service]
    API --> DB[(PostgreSQL)]
    Worker[Monitoring worker] --> DB
    Worker --> Target[Approved HTTPS targets]
    Worker --> Detector[Isolation Forest and MAD]
```

```mermaid
erDiagram
    APP_USERS ||--o{ SESSIONS : owns
    APP_USERS ||--o{ MONITORS : owns
    APP_USERS ||--o{ ACTIVITY_LOG : sees
    APP_USERS ||--o{ NOTIFICATIONS : receives
    MONITORS ||--o{ CHECK_RESULTS : tracks
    MONITORS ||--o{ INCIDENTS : affects
    MONITORS ||--o{ ANOMALY_EVENTS : detects
    CHECK_RESULTS ||--o| ANOMALY_EVENTS : scores
    CHECK_RESULTS ||--o{ INCIDENT_EVENTS : supports
    INCIDENTS ||--o{ INCIDENT_EVENTS : changes
    INCIDENT_EVENTS ||--o| NOTIFICATIONS : emits
```

| Layer | Stack |
| --- | --- |
| Dashboard | Next.js, TypeScript, Tailwind CSS, Recharts, and Radix primitives |
| Control API | FastAPI, Pydantic, SQLAlchemy, and Alembic |
| Worker | Python asyncio, HTTPX, and Scikit-learn |
| Persistence and delivery | PostgreSQL, Docker Compose, GitHub Actions, Vercel, and Neon |

Production uses Vercel for public Next.js, a private FastAPI service binding and one Docker-backed monitoring daemon. Neon provides PostgreSQL. [Architecture details](docs/architecture.md) · [API reference](docs/api.md) · [Development guide](docs/development.md) · [Deployment runbook](docs/deployment.md)

## Detection and evaluation

The worker uses log latency and a rolling error share, with a minimum latency increase gate before scoring. Isolation Forest requires 50 successful historical samples and the median absolute deviation (MAD) fallback requires eight. Findings persist their method, raw score, expected and observed latency, and source counts for the baseline.

A reproducible, forward 120-observation synthetic holdout produced 10 true positives, 108 true negatives, zero false positives and two false negatives for each configuration. Precision was 100%, recall 83.3%, F1 90.9% and false-positive rate 0% on that fixture. MAD produced all ten detections in the combined configuration. The holdout supplies no independent estimate of production performance. [Methodology and limits](AUDIT_REPORT.md#machine-learning-evaluation)

## Security and verification

FastAPI enforces ownership, Argon2id password hashes, revocable server-side sessions, and Origin checks for writes. The worker checks approved HTTPS hosts at enrollment and request time, validates DNS, pins the public address and refuses redirects. Seeded observations can train the detector and are excluded from live uptime and latency calculations. [Security and test evidence](AUDIT_REPORT.md) · [Release checklist](PROGRESS.md)

The audit release passed 19 Python tests, eight Playwright tests, frontend lint and type checks, the production build and the full Docker Compose monitoring workflow. [GitHub Actions run](https://github.com/saiabhishek-D/traceops-ai/actions/runs/51502709384)

Use [interview preparation](INTERVIEW_PREP.md) for the walkthrough, design trade-offs and resume bullets.

## Operational limits

Targets require an operator-approved hostname. Uptime is the fraction of eligible probes that succeeded over the selected window, so it depends on sample cadence and excludes policy blocks. The detector needs historical samples and its score is an outlier measure. Alert delivery is in-app. The project does not include password recovery, data retention automation, or a high-availability database deployment.

Services and API Monitors use the same persisted resource. Grouping multiple endpoints under one service is future work.

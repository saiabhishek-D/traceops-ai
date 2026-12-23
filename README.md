# TraceOps AI

TraceOps AI monitors HTTP endpoints and records changes in availability and latency. Operators can configure checks, review the evidence behind incidents, and follow recovery from the same dashboard.

[Live application](https://traceops-ai-gamma.vercel.app) · [Release evidence](PROGRESS.md)

![TraceOps AI dashboard in demo mode](docs/screenshots/dashboard.png)

The screenshot shows the browser-local demo. The live workspace reads PostgreSQL through FastAPI. Its latency signals show the detector and raw score, plus the number of seeded samples when a controlled baseline is present.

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

| Layer | Stack |
| --- | --- |
| Dashboard | Next.js, TypeScript, Tailwind CSS, Recharts, and Radix primitives |
| Control API | FastAPI, Pydantic, SQLAlchemy, and Alembic |
| Worker | Python asyncio, HTTPX, and Scikit-learn |
| Persistence and delivery | PostgreSQL, Docker Compose, GitHub Actions, Vercel, and Neon |

Read the [system and database diagrams](docs/architecture.md), [API reference](docs/api.md), [development guide](docs/development.md), and [deployment runbook](docs/deployment.md). The [release checklist](PROGRESS.md) records which checks were executed and their results. See [interview preparation](INTERVIEW_PREP.md) for design trade-offs and evidence-based resume bullets.

The [release CI run](https://github.com/saiabhishek-D/traceops-ai/actions/runs/51369107138) passed 17 Python tests, six browser tests, frontend lint and type checks, the production build, and the full Docker Compose monitoring workflow.

## Operational limits

Targets require an operator-approved hostname. Uptime is the fraction of eligible probes that succeeded over the selected window, so it depends on sample cadence and excludes policy blocks. The detector needs historical samples and its score is an outlier measure. Alert delivery is in-app. The project does not include password recovery, data retention automation, or a high-availability database deployment.

Services and API Monitors use the same persisted resource. Grouping multiple endpoints under one service is future work.

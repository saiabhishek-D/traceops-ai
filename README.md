# TraceOps AI

TraceOps AI is a CSE placement portfolio project for API monitoring and incident detection. The first milestone provides a Next.js liveness page, a FastAPI process health endpoint, an opt-in failure simulator, and a PostgreSQL schema with synthetic fixtures.

The [architecture](docs/architecture.md), [roadmap to December 24, 2026](docs/roadmap.md) and [acceptance criteria](docs/acceptance.md) describe the upcoming authentication, scheduled checks, metrics, incident detection and dashboard. [AGENTS.md](AGENTS.md) records contributor instructions.

## Run with Docker Compose

From the repository root in PowerShell, copy the example environment file, set a local password in `.env`, and start the services. Docker with the Compose plugin is required.

```powershell
Copy-Item .env.example .env
# Edit POSTGRES_PASSWORD in .env before running Compose.
docker compose --profile demo up --build -d --wait
```

| Local endpoint | Expected use |
| --- | --- |
| `http://localhost:3000` | Next.js page with the control API's liveness at page load |
| `http://localhost:8000/healthz` | FastAPI process liveness |
| `http://localhost:8000/docs` | OpenAPI documentation |
| `http://localhost:8001/probe?scenario=healthy` | Demo target, requires the demo profile |

The demo target accepts `healthy` (200), `slow` (200 after 1.5 seconds) and `failure` (503). Unknown scenarios return 422. Omit `--profile demo` when you only need the base stack. Shut down with `docker compose --profile demo down`; the database volume persists.

### Seed and exercise the database

PostgreSQL initializes `db/001_initial.sql` when its volume is first created. The API liveness endpoint is independent of the database. The seed inserts a disabled fixture account, a disabled monitor and eight synthetic results from 10:00–10:07 UTC on December 13, 2026. Five succeeded. There are no demo credentials.

```powershell
1..2 | ForEach-Object {
    Get-Content -Raw db/seed_demo.sql |
        docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U traceops -d traceops -f -
    if ($LASTEXITCODE -ne 0) { throw "Demo seed failed" }
}
Get-Content -Raw db/test_schema.sql |
    docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U traceops -d traceops -f -
```

## Run locally without Docker

Use Node.js 24 and Python 3.12. Open two terminals from the repository root.

API terminal

```powershell
Set-Location apps/api
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m uvicorn traceops.main:app --port 8000
```

Web terminal

```powershell
Set-Location apps/web
npm.cmd ci
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run build
npm.cmd run dev
```

Visit `http://localhost:3000`. Stop the API and reload to exercise the unavailable state. To launch the demo target in another terminal, run `.\.venv\Scripts\python.exe -m uvicorn traceops.demo:app --port 8001` from `apps/api`.

The web app defaults to `http://127.0.0.1:8000`. To override the origin, copy `apps/web/.env.example` to `apps/web/.env.local` and edit `TRACEOPS_API_BASE_URL`. Compose sets the origin to the internal API service name. The variable is read by the Next.js server.

## Explain the design in an interview

- **What does the scaffold prove?** A page request reaches the Next.js server, which fetches a bounded liveness response from FastAPI. Page rendering still succeeds when FastAPI is unavailable. A future database readiness route can check whether it is safe to serve data.
- **Why isolate the simulator?** Its fixed scenarios reproduce status and latency changes without targeting a third-party service. A separate local process keeps the simulator route out of the control API.
- **Why enforce idempotency in SQL?** A uniqueness constraint protects stored check slots even if two writes race. The partial unique index lets a monitor retain incident history while allowing one open incident of each kind.
- **Why add one worker and the ML model later?** A process with its own lifecycle can run probes independently of request handlers. Shipping a measurable rule first gives Isolation Forest a comparison point and gives new monitors a cold-start path.

Read [the CI workflow](.github/workflows/ci.yml) for the automated checks. It runs on pushes and pull requests after the code is in GitHub.

# Development guide

Use [Docker Compose](../README.md#quick-start) for the local stack or run the web and API processes directly with Node.js 24 and Python 3.12.

## Run without Docker

In the first terminal, start the control API.

```sh
cd apps/api
python -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
python -m uvicorn traceops.main:app --port 8000
```

On Windows PowerShell, use `.\.venv\Scripts\python.exe` for the install and server commands after creating the virtual environment.

In a second terminal, start the web app.

```sh
cd apps/web
npm ci
npm run dev
```

On PowerShell, use `npm.cmd` if execution policy blocks `npm.ps1`. Open [localhost:3000](http://localhost:3000). To run the simulator directly, start `python -m uvicorn traceops.demo:app --port 8001` from `apps/api` using the same virtual environment in a separate terminal.

## Configuration

| Variable | Where to set it | Purpose |
| --- | --- | --- |
| `POSTGRES_PASSWORD` | Root `.env` | Password for the local PostgreSQL instance started by Compose. |
| `TRACEOPS_API_BASE_URL` | `apps/web/.env.local` for native development | Server-side origin of the control API. Defaults to `http://127.0.0.1:8000`. Compose sets it to `http://api:8000`. |

The web page fetches `/healthz` on each load with a 1.5-second deadline. This endpoint reports whether the FastAPI process responds. The current endpoint makes no database connection.

## Demo data and schema checks

Compose applies [the initial schema](../db/001_initial.sql) when PostgreSQL creates its data volume. The [demo fixture](../db/seed_demo.sql) is explicitly loaded into the local database. It creates a disabled account, a disabled monitor, and eight synthetic checks spanning 10:00–10:07 UTC on December 13, 2026. Five of the eight checks succeeded.

From the repository root, run the following in a POSIX shell.

```sh
docker compose up -d --wait db
cat db/seed_demo.sql db/seed_demo.sql db/test_schema.sql |
  docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U traceops -d traceops -f -
```

In PowerShell, replace the `cat` line with:

```powershell
Get-Content -Raw -Path db/seed_demo.sql,db/seed_demo.sql,db/test_schema.sql |
    docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U traceops -d traceops -f -
```

The checks confirm repeatable seeding, rejection of duplicate check slots and open incidents, valid HTTP outcome data, and incident events belonging to the same monitor as their triggering check.

## Verify changes

| Component | Commands |
| --- | --- |
| Web, from `apps/web` | `npm ci`, `npm run lint`, `npm run typecheck`, `npm run build` |
| API, from `apps/api` | Install `requirements-dev.txt` in the virtual environment, then run `python -m pytest -q` |
| Database, from the repository root | Run the schema checks above against a fresh local database |

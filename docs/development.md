# Development and operations

## Local stack

From the repository root, copy `.env.example` to `.env` and set `POSTGRES_PASSWORD`. For live external monitoring, set `TRACEOPS_ALLOWED_HOSTS` to exact, authorized DNS hostnames. Open the browser at the same origin as `TRACEOPS_APP_ORIGIN`, which defaults to `http://localhost:3000`.

```sh
docker compose up --build -d
docker compose ps
docker compose logs --tail=50 api worker
docker compose down
```

PostgreSQL is internal to Compose. The database volume survives `down`. The one-shot `migrate` container applies Alembic revisions before the API and worker start. Review changes and take a backup before applying migrations to an existing database.

## Controlled demo

In `.env`, set `TRACEOPS_DEMO_PROBE_URL=http://demo:8001/managed` and set `TRACEOPS_DEMO_TOKEN` to a generated local secret. Set the token in your terminal environment too when running the smoke script.

```sh
docker compose --profile demo up --build -d --wait
python scripts/workflow_smoke.py
```

Use a disposable local stack for the smoke script. It creates a unique test account, adds an opted-in `demo://probe` monitor, seeds its historical training baseline, changes the simulator, and archives the monitor after verification. It drives the app through the Next.js API relay and real worker.

For a manual demonstration, create a `demo://probe` monitor in your workspace and run the seed command with that account's email. The 80 synthetic records support training. They are excluded from live uptime and latency metrics.

```sh
docker compose exec worker python -m traceops.seed_baseline you@example.test
```

The isolated simulator accepts an authenticated `PUT /scenario` with `{"mode":"normal"}`, `{"mode":"spike"}`, `{"mode":"error"}`, or `{"mode":"downtime"}`. Send the token as a Bearer credential to port 8001 on loopback. Recovery uses `normal` again. Use **Check now** in the monitor menu. The endpoint rate-limits repeated manual requests to one every 15 seconds per monitor.

## Native development and tests

Use Node.js 24, Python 3.12, and PostgreSQL 17. Set `DATABASE_URL` on the Python processes. From `apps/api`, create and activate a virtual environment, then run:

```sh
python -m pip install -r requirements-dev.txt
python -m alembic upgrade head
python -m uvicorn traceops.main:app --port 8000 --no-access-log
```

In a separate terminal with the same `DATABASE_URL`, run `python -m traceops.worker` from `apps/api`. From `apps/web`, run `npm ci` and `npm run dev`. The Next.js server defaults to a backend at `http://127.0.0.1:8000`. Use `TRACEOPS_DATA_MODE=demo` to run the browser-local fixtures separately.

- Backend. Run `python -m pytest -q` from `apps/api`. Supply `TRACEOPS_TEST_DATABASE_URL` for the integration cases. They reset the schema data in a disposable database whose name must end in `_test`.
- Frontend. From `apps/web`, run `npm run lint`, `npm run typecheck`, `npm run build`, `npx playwright install chromium`, and `npm run test:e2e`. Use `TRACEOPS_BROWSER_CHANNEL=msedge` to run against Microsoft Edge if installed.
- Compose. The GitHub Actions database job builds the images, checks PostgreSQL constraints, and runs the controlled workflow.

# TraceOps AI

API monitoring and incident detection built with Next.js, FastAPI, and PostgreSQL. The project is designed to turn scheduled HTTP checks into latency measurements, uptime summaries, and a traceable incident history.

The dashboard includes interactive latency, uptime, request outcome, error rate, availability, and anomaly charts. It also includes a searchable service inventory, browser-local monitor editing, incident timelines, anomaly explanations, alerts, and an activity log.

Monitoring data and ML confidence scores come from labeled demo fixtures. The control API indicator checks the real FastAPI process through a same-origin Next.js endpoint. Authentication, persisted monitors, and scheduled checks are tracked in the [roadmap](docs/roadmap.md).

![TraceOps AI overview showing metric cards, latency history, service availability, and active incidents](docs/screenshots/dashboard.png)

[Dark-mode service inventory on mobile](docs/screenshots/services-mobile.png)

## Quick start

Install Docker with the Compose plugin. From the repository root, copy `.env.example` to `.env` and set a local `POSTGRES_PASSWORD`.

```sh
docker compose --profile demo up --build -d --wait
```

| Service | Local URL |
| --- | --- |
| Web application | [localhost:3000](http://localhost:3000) |
| API liveness | [localhost:8000/healthz](http://localhost:8000/healthz) |
| OpenAPI reference | [localhost:8000/docs](http://localhost:8000/docs) |
| Demo target | [localhost:8001/probe](http://localhost:8001/probe) |

Explore sample data on the dashboard. Add or edit a monitor from **Services** or **API Monitors**. Use **Refresh workspace** to recheck FastAPI liveness. To test the unavailable state, stop the API with `docker compose stop api`. Restore it with `docker compose start api`.

The isolated demo target accepts `?scenario=healthy` for HTTP 200, `?scenario=slow` for HTTP 200 after 1.5 seconds, and `?scenario=failure` for HTTP 503.

Run `docker compose --profile demo down` to stop the stack. PostgreSQL data stays in the Compose volume.

## Repository layout

| Path | Purpose |
| --- | --- |
| [`apps/web`](apps/web) | Next.js App Router, TypeScript, Tailwind CSS, Shadcn UI primitives, Recharts, and Playwright |
| [`apps/api`](apps/api) | FastAPI control service, isolated demo app, and Python tests |
| [`db`](db) | PostgreSQL schema, repeatable demo seed, and database checks |
| [`docs`](docs) | Architecture, development guide, roadmap, and acceptance criteria |

## Engineering documentation

- [Architecture](docs/architecture.md) covers service boundaries, session security, outbound request policy, and incident semantics.
- [Development guide](docs/development.md) covers native setup, configuration, demo data, and verification commands.
- [Roadmap](docs/roadmap.md) and [acceptance criteria](docs/acceptance.md) define milestones and expected behavior.
- [GitHub Actions](https://github.com/saiabhishek-D/traceops-ai/actions) runs web lint and type checks, the production build, dashboard browser tests, Python tests, and PostgreSQL schema checks.

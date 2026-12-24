# Deployment runbook

## Hosted topology

[The Vercel Services configuration](../vercel.json) deploys Next.js and FastAPI together. Public traffic goes to Next.js. Its private service binding injects the FastAPI base URL. The Docker-backed Vercel Daemon starts the Alembic migration and then the monitoring worker. Both Python services use managed PostgreSQL on Neon.

Use the existing TraceOps AI project and database recorded in [release progress](../PROGRESS.md). Select the repository root for Vercel because the manifest describes multiple services. Use Node.js 24 for the web service. The daemon builds the root Dockerfile. Keep the repository private and turn off Vercel Deployment Protection for the public app domain. Application authentication still governs workspace requests.

## Production environment

| Setting | Scope |
| --- | --- |
| `DATABASE_URL` | Sensitive PostgreSQL connection string with TLS enabled. The daemon also uses it to run Alembic. |
| `TRACEOPS_APP_ORIGIN` | Exact production HTTPS origin. |
| `TRACEOPS_ALLOWED_HOSTS` | Exact, authorized public HTTPS hostnames. |
| `TRACEOPS_INVITE_CODE` | Encrypted production registration secret. Share through a separate trusted channel. |
| `TRACEOPS_DATA_MODE` | Set to `live`. |
| `TRACEOPS_WORKER_CONCURRENCY` | Small, bounded worker concurrency. |
| `TRACEOPS_API_BASE_URL` | Supplied by the service binding. For separate hosting, set the HTTPS API origin in the Next.js server environment. |

The browser calls the web origin. FastAPI checks the original Origin header and uses Secure cookies on HTTPS. This flow requires no wildcard CORS settings. Leave the simulator URL and control token unset in hosted production.

## Verify a release

1. Confirm the intended Git commit is **Ready**, the domain opens in a fresh browser without a Vercel login, and `/demo` opens without an invitation.
2. Confirm `/api/control-status` reports the bound API as reachable. Request `/api/backend/workspace` before signing in and expect 401.
3. Register with the production invite, sign in, create a monitor for an approved endpoint you own, and request **Check now**. Confirm the worker persists a timestamp, status and latency.
4. Verify that a second account has an empty inventory and receives 404 when addressing the first account's monitor. Sign out and repeat the unauthenticated request.
5. Run the controlled Docker workflow to reproduce fault, anomaly, incident and recovery transitions without affecting a public service.

For a production release drill, `TRACEOPS_RELEASE_FIXTURE_START` can set a single UTC timestamp for the read-only `/api/release-fixture` target. The route returns 404 outside its brief window and exposes no account data. It returns a controlled delay, then HTTP 500, then healthy responses. Use a disposable workspace and archive its temporary monitor afterward.

Vercel Services and Daemons are beta. Always-running daemon memory consumes Hobby quota even while idle. Monitor both platform quotas, and move to a continuously available Docker host if the workload outgrows the free allocation. [Vercel daemon limits](https://vercel.com/docs/daemons/limits)

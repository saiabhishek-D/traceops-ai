# TraceOps AI contributor instructions

## Scope

- Read [the roadmap](docs/roadmap.md) and [acceptance criteria](docs/acceptance.md) before starting work. Implement the requested milestone only.
- Preserve a single repository with a Next.js UI, a FastAPI control API, PostgreSQL and a separate future worker process. Add dependencies when a milestone uses them.
- Update the architecture, run commands and acceptance criteria when their contracts change. Report the environment, test evidence and any checks still pending.

## Boundaries

- Keep authorization and owner-scoped data access in FastAPI. Validate in the API even when the browser validates the same input.
- Keep monitoring network calls in the worker. Any future target policy must pass both enrollment and connect-time checks before user-provided URLs can be enabled.
- Keep the simulator opt-in and apart from the public control API. Use fixed, bounded modes and synthetic fixtures.
- Read secrets from environment or a secret store. Keep session tokens, passwords, probe credentials and response bodies out of logs and fixtures.
- Change the database through versioned SQL. Once a version is in use, add a migration for subsequent changes. Use UTC timestamps and preserve check and incident idempotency.

## Checks

- From `apps/web`, run `npm ci`, `npm run lint`, `npm run typecheck` and `npm run build`.
- From `apps/api`, install `requirements-dev.txt` into a virtual environment and run `python -m pytest -q`.
- After schema changes, apply migrations on a clean PostgreSQL database, run the seed twice, and execute `db/test_schema.sql`. Use the [development guide](docs/development.md) to repeat the database check.
- Add focused regression tests for changed security and product behavior. Use a fake clock and controlled target fixtures where appropriate.

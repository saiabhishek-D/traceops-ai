# TraceOps AI interview preparation

## System walkthrough

The Next.js dashboard reads authenticated, account-scoped views of PostgreSQL through FastAPI. Browser actions enqueue or configure work. A separate asyncio process claims schedules and executes HTTPX probes. That separation keeps outbound requests and slow endpoints out of interactive request handlers.

Explain a fault using its persisted check, an incident state transition, and an in-app notification. An availability incident opens after three consecutive failures, which reduces one-off noise. Two successful checks establish recovery. A latency incident uses model findings and returns to baseline before automatic resolution.

## Technical questions

| Question | Answer |
| --- | --- |
| How do multiple workers avoid duplicate state? | Short row locks and lease tokens coordinate claim ownership. Network requests run outside the transaction. The commit rechecks the lease and a database uniqueness constraint guards the monitor and schedule pair. Requests themselves can repeat when a lease expires. |
| How do you prevent outbound requests from reaching private infrastructure? | Require exact approved HTTPS hostnames, validate every DNS answer, pin the public address, preserve TLS hostname verification, and reject redirects. The simulator uses an operator-set fixed URL. |
| What does the anomaly score mean? | Isolation Forest measures model deviation. Median absolute deviation provides a robust fallback. Scores use method-specific scales and cannot establish root cause. |
| How is uptime estimated? | Successful eligible probes divided by eligible attempts. Failed HTTP, timeout, and network outcomes affect the denominator. Blocks and seeded samples do not. Gaps remain unknown. |
| How do sessions remain private? | FastAPI checks owner scope for reads and writes. Passwords use Argon2id. Only the digest of a revocable opaque session is persisted. Cookies are HTTP-only and Secure on HTTPS, and writes enforce the configured Origin. |
| How do you ship schema changes? | Alembic migrations run before the API and worker in Compose. An advisory transaction lock prevents multiple migration runners from racing. Backups provide the rollback path for data-bearing schema changes. |
| What improvement comes first? | Add data retention and worker observability, then tune the detector on representative, time-ordered labels. A controlled demonstration measures behavior under its fixture conditions. |

## Resume bullets

- Built a Next.js and FastAPI monitoring application backed by PostgreSQL, with per-account monitor management, uptime and latency charts, and persistent incident timelines.
- Implemented an asynchronous HTTPX worker with approved-host validation, DNS pinning, recoverable leases, and database-enforced scheduling idempotency.
- Built a Scikit-learn Isolation Forest pipeline with distance-from-baseline evidence and a median absolute deviation fallback. Verified latency and availability incident creation and recovery in a controlled HTTP workflow.
- Added 17 Python tests covering tenant isolation, probe safety, and incident persistence, plus six Playwright browser tests for dashboard workflows. The controlled model demonstration used 80 explicitly labeled historical samples.

Cite [the release progress](PROGRESS.md) for the exact test and hosting evidence. Avoid turning fixture results into production accuracy or uptime claims.

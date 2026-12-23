# TraceOps AI architecture

## Current execution

The Next.js App Router renders the dashboard shell and eight workspace routes. The browser calls `GET /api/control-status` on load or refresh. The route handler checks FastAPI's `GET /healthz` using the operator-configured origin, a 1.5-second deadline, and redirects disabled. PostgreSQL runs independently. The optional demo ASGI app provides fixed healthy, slow and HTTP failure responses.

### Frontend boundaries

| Location | Responsibility |
| --- | --- |
| `apps/web/app` | App Router entry points, metadata, and the same-origin liveness route |
| `apps/web/components/dashboard` | Shared shell, workspace state, route views, and lazy-loaded Recharts components |
| `apps/web/components/ui` | Shadcn-style source components with Radix behavior for dialogs and menus, plus shared button styling |
| `apps/web/lib/monitoring` | Typed data contract, demo adapter, fixtures, input normalization, and formatting |

The demo adapter generates deterministic time buckets from synthetic request counts. Uptime and average latency are calculated from those counts, and percentage changes compare equal-length windows. The service availability chart uses the latest inventory states. A new monitor starts in **Pending** because it has no observed checks. Browser storage owns only demo edits and display preferences.

### Day 3 integration

Add a FastAPI-backed implementation of `MonitoringClient` behind same-origin Next.js routes. Map authenticated API responses into the existing workspace, telemetry, monitor, and incident types at the adapter boundary. Define response schemas and contract tests for validation failures, unauthorized requests, unavailable telemetry, and empty results. Keep demo storage independent and switch the UI's source labels only when the corresponding data comes from FastAPI. Probes and outbound target enforcement belong in the worker.

## Proposed MVP topology

```mermaid
flowchart LR
    Browser --> Web["Next.js / same-origin API proxy"]
    Web --> API["FastAPI control API"]
    API --> PG[("PostgreSQL")]
    Worker["Monitoring worker"] --> PG
    Worker --> Policy["Outbound target policy"]
    Policy --> Target["Approved HTTP target"]
    Worker --> Detector["Latency rules and Isolation Forest"]
```

| Component | Responsibility |
| --- | --- |
| Next.js | Monitor configuration, status charts and incident timeline. A same-origin proxy forwards application API calls and session cookies. |
| FastAPI | Authentication, ownership checks, validated monitor configuration and bounded history reads. Add database readiness when a database connection exists. |
| Worker | Launch one worker process from the Python codebase. Load due monitors, probe with bounded concurrency, evaluate results and record transitions. |
| PostgreSQL | Persist users, sessions, monitor schedules, check results and incident events. Index reads by monitor and time. |
| Demo target | Opt-in local service with deterministic responses. A future demo preset maps fixed scenario IDs to a trusted, isolated target. |

A separate worker gives checks their own lifecycle, timeouts and restart behavior. PostgreSQL already holds the schedule and run history. Start with one worker replica and define horizontal scheduling only if it becomes necessary.

## Authentication and target security

- Use Argon2id password hashing and random opaque session tokens. Store a SHA-256 digest of each token server-side, enforce expiry, and delete the session on logout. Serve the cookie as `HttpOnly`, `SameSite=Lax` and `Secure` over HTTPS. Validate the configured application origin for state-changing requests, including login, and rate-limit login attempts. Use a separate loopback-only HTTP development configuration. [OWASP session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) · [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
- Derive owner identity from the session. Scope every monitor, result and incident query to that owner. Use parameterized queries and bounded request fields. Keep database credentials on the server.
- Start with an operator-maintained hostname allowlist of services the operator is authorized to monitor. Validate the exact canonical hostname, HTTP(S) scheme and permitted port. Reject URL credentials and fragments. At each probe, accept only permitted public DNS results and connect to an approved resolved address while preserving the intended Host and TLS verification. Disable redirects and ambient proxies, cap the overall deadline and response intake, and restrict worker egress where available. Apply the policy before enabling target registration. The isolated demo preset uses fixed local destinations sourced from deployment configuration. [OWASP SSRF prevention](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)
- Use logs for monitor IDs, timings and failure categories. Exclude response bodies, cookies and URL query strings. The schema constrains URL length. The API and worker will enforce URL and connection policy.

## Probe and incident semantics

- Treat HTTP 2xx as success. Record HTTP failures, timeouts, network failures and policy blocks distinctly. Measure elapsed probe time using a monotonic clock and store timestamps as `timestamptz`.
- Read a due slot, then perform the network request outside the database transaction. In a short write transaction, lock the monitor row and confirm it is still enabled and the captured configuration and due slot still match. Write the result, update incident state, and advance the schedule together. A unique monitor/slot pair prevents duplicate stored results after retries. A crash before commit can repeat the HTTP request. Skip elapsed slots after a long outage and surface the gap in freshness.
- Report observed uptime as successful checks divided by attempted checks in a selected window. Count HTTP, network and timeout failures in the denominator. Surface policy blocks and unobserved periods separately, render an empty denominator as “No data,” and compute latency percentiles on successful checks.
- Open an availability incident after three consecutive failures and resolve after two consecutive successes, using committed results in schedule order. Process blocked outcomes as policy issues outside these counts. PostgreSQL allows one open incident of each kind per monitor, and the event table records the triggering check within that monitor. [PostgreSQL partial unique indexes](https://www.postgresql.org/docs/17/indexes-partial.html)
- Evaluate a latency rule first, then compare a seeded Scikit-learn Isolation Forest against it on time-ordered holdout data. Train per monitor from earlier successful checks, require at least 50 baseline observations, and keep the threshold-based fallback during cold start or model errors. Treat two consecutive anomalous successful checks as an opening condition and two consecutive normal successful checks as recovery. Persist the rule or model version, score and triggering facts in the incident events. The score signals unusual timing. It cannot establish a root cause. [Scikit-learn Isolation Forest](https://scikit-learn.org/stable/modules/generated/sklearn.ensemble.IsolationForest.html)

## Dashboard and optional additions

Make the dashboard near-real-time with a five-second poll of bounded owner-scoped snapshots while the tab is visible. Show last check time, stale status, and retry after a transient read failure. Start with this freshness target and measure it in the demo.

Optional explanations can turn persisted facts into a deterministic timeline summary with no paid service. Optional alerts can start in-app with deduplication on incident and transition. The scripted demo should run with both options disabled.

## Schema map

| Table | Key invariant |
| --- | --- |
| `app_users` | Normalized email is unique. Active accounts require a password hash. |
| `sessions` | Digest is the primary key and expiry is later than creation. |
| `monitors` | Owner and monitor name are unique together. Enabled monitors are indexed by next due time. |
| `check_results` | One stored outcome per monitor and schedule slot. HTTP codes match the outcome. |
| `incidents` | At most one open incident per monitor and kind. |
| `incident_events` | Open and resolve events reference checks and incidents for the same monitor. |

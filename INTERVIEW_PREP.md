# TraceOps AI interview preparation

## Project motivation and system walkthrough

I chose API monitoring because it connects familiar HTTP behavior to engineering questions about failure, concurrency, data quality and security. An operator needs to know when latency or availability changes, which observation opened an incident and whether the service recovered. TraceOps AI records that trail in one workspace.

The Next.js dashboard reads authenticated, account-scoped views of PostgreSQL through FastAPI. Monitor actions configure schedules or queue work. A separate asyncio process claims schedules and executes HTTPX probes. The same database transaction records a check, any anomaly or incident transition, and the resulting alerts. The active dashboard tab polls for updates.

## Technical questions

| Question | Answer |
| --- | --- |
| Why use Next.js and FastAPI? | Next.js supplies the TypeScript UI and a same-origin relay. FastAPI supplies typed Python contracts and shares monitoring and ML types with the worker. |
| Where is the frontend boundary? | Dashboard components use a typed client provided by the workspace. Route layouts choose the live entry point or browser demo. Components share rendering, filters and accessible controls across modes. |
| How do you keep the demo safe? | `/demo` uses fixture data and browser storage. Its controls call only the demo adapter. A network-observing browser test exercises navigation and local mutations and records zero API or target requests. |
| How does the dashboard receive live updates? | The visible tab refreshes the workspace on a ten-second interval. Database changes appear on the next successful fetch. An explicit refresh also checks API liveness. |
| What does the API expose? | FastAPI serves versioned authentication, monitor, workspace, telemetry, alert and incident resources. Pydantic validates inputs and documents responses through OpenAPI. |
| Why does Check now return 202? | The API stores a due timestamp and acknowledges queuing. The worker later executes and commits the probe. The dashboard reads the result after that commit. |
| How do core database entities relate? | An account owns monitors and sessions. Monitors collect checks, anomalies and incidents. Incidents have timeline events. A transition can emit an owner-scoped notification. |
| Why use PostgreSQL for scheduling? | It already persists monitor configuration. Row locks and `SKIP LOCKED` let the worker coordinate claims with the same database, without a separate queue service for this workload. |
| How do workers prevent duplicate stored checks? | The claim writes a lease token. Commit validates ownership and the slot, and a unique constraint protects the monitor and scheduled timestamp. An expired lease can lead to a repeated outbound request. |
| Why run network I/O outside a transaction? | A slow dependency should avoid holding database locks throughout the request. The worker takes a short lock for the claim and another for guarded completion. |
| What happens during a monitor edit? | A metadata edit preserves the schedule and active lease. Completion verifies the endpoint revision, timeout and enabled state before using a result. The worker drops an obsolete result and advances the schedule. |
| How does the worker bound its workload? | It limits concurrent probes, caps the request deadline and polls for due rows. The API caps workspace monitors and limits manual requests. |
| How is uptime estimated? | Divide successful eligible probes by eligible attempts. HTTP failures, timeouts and network errors affect the denominator. Seeded results and policy blocks are excluded. Gaps are unknown. |
| How is latency reported? | Successful measured probes feed latency aggregates. A timeout contributes to availability tracking and retains its own outcome. |
| Which features feed Isolation Forest? | The detector uses log-transformed latency and the share of failed observations in the current plus up to four prior samples. |
| How does Isolation Forest detect an outlier? | Trees split feature ranges at random. Points isolated with shorter paths are more unusual. The application uses the negative decision-function margin as an outlier score. |
| How does the model retrain? | An eligible monitor needs at least 50 successful historical samples. The in-process model cache lasts five minutes per target revision, and the worker considers up to 192 earlier non-blocked observations. |
| What does MAD do? | The median gives expected latency. Median absolute deviation estimates robust spread. After eight successful historical samples the fallback can flag a sufficiently large excess. |
| Can I compare score values across methods? | Each method has its own scale. Explain the method and its supporting latency and history, without treating a raw value as a probability. |
| How did you prevent leakage in evaluation? | The baseline was generated first and frozen. The detector fit on earlier samples only. Holdout points were scored once and never appended to the training history. |
| What did the experiment actually show? | Both configurations observed 10 true positives, 108 true negatives, zero false positives and two missed spikes. MAD produced all ten detections in the combined mode. A separate controlled workflow exercised the Isolation Forest path. |
| How did you measure detection latency? | The evaluator times warm detector scoring. Detected single-point spikes fired at their first sampled observation. End-to-end alert delay additionally depends on cadence, probe time and incident confirmation. |
| What makes an incident different from an anomaly? | An anomaly is per-check evidence. Two consecutive latency findings can open one warning incident. Availability opens its own critical incident after three consecutive eligible failures. |
| What if someone acknowledges or resolves an incident manually? | Acknowledgement writes an event and keeps automatic recovery available. A manual resolution updates the timeline. Continued failure can trigger a new incident under the normal rule. |
| How do incidents recover and stay deduplicated? | Unique constraints limit each monitor to one open incident per kind. Two successful observations resolve availability. Latency also requires the return-to-baseline condition. Alerts use a unique transition reference. |
| Why use opaque session cookies? | FastAPI can revoke the stored digest immediately on logout. The browser holds the random token in an HttpOnly, SameSite cookie with Secure enabled on HTTPS. |
| How do you handle passwords? | Argon2id hashes passwords with memory cost. The authentication route uses a dummy hash for unknown accounts and PostgreSQL-backed rate limits before password verification. |
| Where do you enforce tenant isolation? | FastAPI scopes monitor, telemetry, incident, alert and activity queries to the authenticated owner. PostgreSQL integration tests attempt cross-account access from a separate session. |
| How does the probe resist SSRF? | Require an exact approved HTTPS hostname on port 443, validate resolved addresses, pin a public IP with the intended TLS hostname, and refuse redirects. The isolated simulator alias uses one operator-configured destination. |
| What is the role of CORS and CSRF controls? | The browser calls the same Next.js origin and the relay forwards to FastAPI. State-changing requests enforce the configured Origin and sessions use SameSite cookies. |
| How do you reduce injection risks? | SQLAlchemy binds query parameters, Pydantic validates request shapes, and React renders supplied names and incident text as text. The worker avoids storing response bodies. |
| How do schema changes ship? | A one-shot Compose service runs Alembic before API and worker startup. Production starts migration from the daemon entry point. PostgreSQL serializes migrations with an advisory transaction lock. |
| How does Docker make startup reproducible? | Multi-stage application images, base dependencies, internal networking and a named database volume are declared together. Service health checks and migration completion gate the local startup order. |
| What does CI cover? | GitHub Actions runs frontend checks and Chromium tests, Python tests with PostgreSQL, plus an isolated Docker Compose workflow from healthy probes through timeout, latency and availability incidents and recovery. |
| How is production deployed? | Vercel routes public HTTPS to Next.js. The control service uses a private binding, a Docker-backed daemon loops over due checks, and both Python services use Neon. Free-tier quotas bound coverage. |
| What would you scale first? | Observe scheduler lag and query cost, add retention, then partition or aggregate check history as volume warrants. Collect representative labels before retuning incident sensitivity. |

## Three-minute demonstration

| Time | Show and explain |
| --- | --- |
| 0:00–0:25 | Open the public demo. Explain that TraceOps AI gives operators a timestamped path from a health check to an incident and recovery. Point to the simulated data label. |
| 0:25–1:05 | Change the overview time range, inspect a chart and open API Monitors. Show status, latency and last check time. Explain sampled uptime and add an example monitor to show validation and local persistence. |
| 1:05–1:50 | Open a seeded incident and mark it as monitoring. Follow its timeline and alert. On Anomaly Detection compare expected and actual latency. Explain the single-check finding, repeated-evidence incident rule and recovery threshold. |
| 1:50–2:30 | Use the architecture diagram to trace browser → FastAPI → PostgreSQL and the worker → approved HTTPS target. Explain leases, tenant checks and why requests, database writes and browser rendering have separate responsibilities. |
| 2:30–3:00 | Show the audit evaluation and test evidence. Explain the two misses, equal holdout results and zero observed false positives on 108 normals. Close with the controlled recovery workflow and the quota and data limitations. |

## Resume bullets

- Built an eight-route API monitoring dashboard using Next.js, TypeScript, FastAPI and PostgreSQL, with tenant-scoped monitor management, latency and uptime charts, incident timelines and in-app alerts.
- Implemented an asynchronous HTTPX worker with bounded concurrency, DNS-pinned HTTPS probes, PostgreSQL leases and unique scheduling keys. Verified latency and availability incident recovery in a controlled HTTP workflow.
- Evaluated Scikit-learn Isolation Forest with a MAD fallback against 120 temporal synthetic observations. The combined configuration detected 10 of 12 injected spikes with zero false positives across 108 normal samples. MAD produced all ten findings.
- Verified release behavior with 19 Python tests, eight Playwright tests and a Docker Compose monitoring drill. Published a browser-only demo that allows monitor and incident exploration without workspace credentials.

Cite [the release progress](PROGRESS.md) for the exact test and hosting evidence. Avoid turning fixture results into production accuracy or uptime claims.

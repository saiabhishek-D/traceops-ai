# TraceOps AI production-readiness audit

TraceOps AI supports an invitation-based live workspace and an anonymous browser-only demo. The monitored service, incident and recovery paths are suitable for a controlled demonstration with approved endpoints. Continuous operations depend on hosting quotas and the single deployment region. The code review covered the application, migrations, infrastructure, product interactions and documentation. Prior release results were used to locate evidence. New checks below refer to the audit release.

## Findings and disposition

| Severity | Finding | Disposition and evidence |
| --- | --- | --- |
| Medium | Monitor edits moved `next_check_at` forward to the current time and cleared leases, making extra probes possible and discarding otherwise valid in-flight work. | Fixed. Edits preserve cadence and lease ownership. Completion refuses obsolete timeout or endpoint configuration. A PostgreSQL regression verifies metadata edits, an obsolete result, schedule advance and the manual cooldown. |
| Medium | The hosted entry point required an invite even for a visitor seeking example data. | Fixed. `/demo` has its own route and browser adapter, with a sign-in link and a reset in Settings. The browser regression observes demo mutations and refresh with zero API or target requests. |
| Medium | The free-tier worker is a single daemon and the service has no independent uptime guarantee. | Retained as a deployment constraint. GitHub's Compose drill and the hosted release evidence verify the workflow in bounded runs. The worker remains subject to [Vercel Daemon quotas](https://vercel.com/docs/daemons/limits) and Neon capacity. |
| Low | The previous holdout summary did not attribute findings by method. | Fixed. The evaluator now reports confusion counts, precision, recall, F1, FPR, method attribution, scoring time and sample delay. MAD generated all detections on this holdout. |
| Low | The shared authentication rate bucket protects password hashing capacity and can also temporarily throttle legitimate users under heavy traffic. | Retained for this scale. The controlled regression verifies eight attempts per email, HTTP 429 with `Retry-After`, and reset after the window. A larger launch would warrant layered edge and account-level limits. |

The scoped review found no unresolved critical or high-severity issue. The evidence covers the code paths and bounded workloads listed here.

## Security verification

- PostgreSQL integration tests verify Argon2id storage, server-side session expiry and revocation, Origin checks, tenant-scoped reads and writes, invalid monitor URLs and duplicate names. The rate-limit regression uses a fake clock and an isolated test database.
- Controlled DNS and HTTP fixtures verify the target allowlist, public address checks, TLS hostname preservation, HTTPS address pinning, deadline behavior and refusal of redirects. The worker inspects response headers and discards bodies. This matches the outbound guardrails described in [OWASP's SSRF prevention guide](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html).
- Source review verified the same-origin relay and private API binding, exact Origin enforcement, SQLAlchemy parameter binding, React text rendering and environment-based secret configuration. The application uses no wildcard CORS allowance. No destructive tests were run on production.
- Full npm audit, including development dependencies, reported zero known findings. `pip-audit` reported zero known findings in both `apps/api/requirements-worker.txt` and `apps/api/requirements-dev.txt`. The checks rely on the advisory databases at run time.
- A targeted secret check found zero matches for recognizable provider tokens, private key markers, literal remote database credentials, or the actual configured database and invite secrets across 257 Git object entries, 18 local browser assets and 13 deployed assets. The check reports locations only and covers the Git history and selected public route assets, with no claim of exhaustive secret detection.

## Verification evidence

| Check | Result |
| --- | --- |
| Python tests against PostgreSQL 17 | 19 passed, zero failed and zero skipped on the final run. The initial invocation reached a stopped local database. After startup, all integration tests ran successfully. |
| Playwright against the production build | Eight passed in Edge locally and Chromium in CI. Includes chart range and keyboard navigation, monitor forms and persistence, incident triage, search, notifications, theme, five viewport widths, demo isolation and live error handling. |
| Frontend compilation | npm clean install, ESLint, strict TypeScript checks and `next build` completed. Both live and demo route families were prerendered. |
| Docker builds, migrations and workflow | Linux CI built and started Compose, applied migrations, checked schema constraints and idempotent seeding, then passed the real HTTP spike, HTTP 500, timeout and recovery path. Docker was unavailable on the Windows desktop. The same workflow passed locally with native processes and scratch PostgreSQL. |
| Hosted workspace and demo | Production HTTPS verified application auth, Secure/HttpOnly/SameSite cookies, Origin checks, tenant isolation, a persisted worker check and owner-scoped telemetry. Edge matched the six overview cards and response-time chart rendering to live data, exercised monitor create/edit/archive and verified a persisted activity entry. Edge verified eight live routes at 320, 390, 768 and 1440 px, and eight demo routes at those widths plus 1024 px. |
| Hosted incident drill | Runtime commit `874e0a6` recorded real HTTPS latency spikes and repeated HTTP 500 responses, opened one latency and one availability incident, and resolved both after recovery. The drill confirmed 80 labeled baseline observations, MAD findings, four persistent alerts, mark-as-read, telemetry and test monitor archival. Isolation Forest was independently exercised by the current native and Compose CI workflows. |

[GitHub Actions run](https://github.com/saiabhishek-D/traceops-ai/actions/runs/51502709384) · [Vercel deployment](https://vercel.com/adps1/traceops-ai/D5azKTwTXpTivtc8n35ULtCqKBMT) · [Live demo](https://traceops-ai-gamma.vercel.app/demo)

## Machine learning evaluation

Run `python -m traceops.evaluate_detector` from `apps/api` after installing `requirements-worker.txt`. The experiment uses random seed `402`, 80 earlier synthetic healthy observations, and a frozen forward holdout of 120 observations with 12 labeled single-sample spikes. Five borderline points belong to the normal class. The cold-start arm uses only the last 40 baseline observations. Holdout labels and samples never enter fitting. The tiny sample size, synthetic feature distribution and fixed baseline limit generalization. The probes in this benchmark are all successful, so the error-share feature has no variation.

| Configuration | TP | FP | TN | FN | Precision | Recall | F1 | FPR | Warm scoring median |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Isolation Forest with MAD fallback | 10 | 0 | 108 | 2 | 100% | 83.3% | 90.9% | 0% | 0.006 ms |
| Cold-start MAD | 10 | 0 | 108 | 2 | 100% | 83.3% | 90.9% | 0% | 0.003 ms |

Each arm caught its ten spikes on the first observed sample, with zero additional probe intervals. Its two misses never triggered. The warm scoring median measures detector compute across the holdout on the audit desktop, including observations that exit at the latency gate. It excludes model fitting, network and scheduling time. An incident requires additional confirming checks. The evaluator attributed every finding in both arms to MAD. The controlled HTTP and PostgreSQL workflows independently exercise true Isolation Forest findings and verify seeded provenance. Anomaly scores use method-specific scales. A larger, clean, time-ordered dataset with real operator labels is needed to estimate production accuracy, scoring stability and detection delay.

Seed rows have `source='seed'`. The detector can use that history and exposes its count with findings. Telemetry restricts uptime and latency to eligible live probe results. The PostgreSQL incident regression seeds 80 samples, then verifies eight observed probes yield 50% uptime and four failures.

## Functional coverage and operational limits

| Original master requirement | Audit status |
| --- | --- |
| 1. Repository assessment | Completed. Reviewed contributor instructions, Day 1 and 2 history, source, migrations, CI and deployment manifests. |
| 2. Backend and database | Completed. Authenticated FastAPI, PostgreSQL, Alembic, Pydantic, structured errors, and scoped persistent monitoring and incident data. Services and API Monitors use one persisted resource. |
| 3. Automated monitoring | Completed. Async claims, bounded requests, blocked-target policy, scheduled and manual execution, historical telemetry and scheduling regression coverage. |
| 4. ML detection | Completed. Historical features, periodic in-process retraining, Isolation Forest, MAD, persisted raw findings and evidence-based explanations. Real-world model efficacy remains unmeasured. |
| 5. Incident management | Completed. Incident creation, deduplication, acknowledgement, recovery, timeline, and durable in-app alerts. |
| 6. Frontend integration | Completed. Eight live routes, source-specific data labels, responsive checks, filters and other workspace interactions. Live failure stays in live mode. |
| 7. Controlled demonstration | Completed. Browser fixtures are separate from the opt-in HTTP simulator and seeded ML baseline. |
| 8. Docker | Completed. Multi-stage builds, migration runner, private named data volume, health checks and Linux Compose CI. |
| 9. Tests and security | Completed for the audit scope. Local Python and browser regressions, strict TypeScript, build and lint, and dependency audits. |
| 10. Public deployment | Completed for bounded use. Vercel provides public HTTPS, private FastAPI and a Docker-backed daemon using Neon. Free-tier allocation limits continuous background execution. |
| 11. Documentation | Completed. Linked system/ER diagrams, API and deployment guides, measured evaluation, screenshots, and interview material. |

Alerts are in-app. External delivery, password recovery, automatic data retention, multi-endpoint service grouping and high availability remain future work. Browser coverage used Chromium and Edge. Accessibility coverage consists of keyboard checks for chart navigation, dialogs and search.

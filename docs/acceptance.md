# Acceptance criteria

## Initial scaffold

| Acceptance criterion | Verification |
| --- | --- |
| The Next.js page returns a reachable state while FastAPI responds and an unavailable state when it is stopped. | Build the app, run both processes, inspect the page in both conditions. |
| The control API serves JSON liveness and returns 404 for the simulator route. | Run API integration tests. |
| The demo target returns 200 for healthy, waits a fixed 1.5 seconds for slow, returns 503 for failure and rejects unknown scenarios with 422. | Run the delay unit test and HTTP integration tests. The delay is bounded and the request accepts only a scenario enum. |
| The baseline schema applies to a fresh database, demo seeding twice yields eight checks, and core database invariants hold. | Apply the schema, seed twice and run `db/test_schema.sql`. |
| The Compose recipe binds public-facing local ports to loopback and keeps the demo opt-in. The repository has lint, build, API test and database CI checks. | Bring Compose up from a clean environment with and without the demo profile. Confirm CI after pushing to GitHub. |

## Day 2 dashboard

| Area | Observable behavior |
| --- | --- |
| Navigation and layout | All eight destinations render directly. The sidebar can collapse on desktop and open as a dialog on mobile. The layout fits a 320 px viewport without horizontal scrolling. |
| Overview | All four time ranges update charts and summary metrics. Chart values are available through keyboard-accessible tooltips. The availability breakdown shows current service status counts. |
| Demo mutations | Monitor creation validates inputs, changes survive a reload, and deletion requires confirmation. Incident updates append a timeline event. Alerts can be marked read. |
| Source labeling | The workspace labels monitoring data as simulated and identifies simulated ML confidence and explanations. The separate liveness indicator follows the result of FastAPI's health check. |
| Failure and empty states | The UI displays empty filtered results and offers a retry or fixture restore when demo state cannot load. |

## MVP

| Area | Observable behavior |
| --- | --- |
| Authentication | A user can sign up, sign in and sign out. Passwords use Argon2id. Expired and revoked sessions receive 401. Cross-origin state changes and repeated login attempts are rejected. No credentials appear in logs. |
| Ownership and validation | Users can create, list, edit and disable their own monitors. They cannot read or mutate another user's monitors, check history or incidents. Invalid fields return a validation error. |
| Outbound safety | Integration tests using controlled DNS and transport fixtures show that prohibited endpoints are rejected before a connection and that the check runner refuses redirects. A separately configured demo preset reaches only the fixed local simulator destinations. |
| Scheduled checks | An enabled monitor writes an outcome per due slot. Disabled monitors receive no new committed result. Simulated retries leave one row per slot and restart gaps appear as stale or missing data. |
| Metrics | The eight fixture checks produce 62.5% observed uptime for the seeded window. Latency summaries count only successful checks. Empty windows and blocked probes have explicit UI states. |
| Availability incidents | Three consecutive failed probes open a single incident, further failures leave it open, and two successful probes resolve it. The timeline contains one event per transition with its triggering check. |
| Latency detection | With 8–49 successful baseline samples the fallback runs. Evaluate the combined detector and the cold-start fallback on a deterministic temporal holdout and record the confusion matrix, scoring time and method attribution. |
| Dashboard | The active-tab dashboard reflects a committed check within ten seconds during a local demo, updates the incident timeline without reload, and shows data freshness if requests fail. |
| Delivery | A fresh clone passes documented checks, CI passes in GitHub, and the recorded demo uses only local software and the controlled target. |
| Public demo and live failures | An unauthenticated visitor can reach `/demo` from sign-in, manipulate simulated data in browser storage and reset it. Demo workspace actions issue zero control API or monitor target requests. Live API errors show a retryable error. |
| Monitor reconfiguration | Metadata edits preserve the active lease and due slot. A result for a changed timeout or endpoint is discarded and the schedule resumes. The manual check cooldown still applies. |

## Optional criteria

- Explanations summarize persisted evidence and label uncertain causes. Missing explanation generation leaves incident handling available.
- In-app alerts appear once per incident transition, including across a retry.

# Implementation roadmap

**Deadline: December 24, 2026**

| Dates in December 2026 | Milestone | Exit evidence |
| --- | --- | --- |
| 13 | Scaffold Next.js, FastAPI, Compose, SQL schema, demo target and CI workflow. | Local builds and tests, liveness smoke, and repeatable fixtures. Record checks still pending. |
| Day 2 | Build the dashboard against a typed demo adapter and preserve real control API liveness. | Exercise all routes, monitor editing, incident triage, chart filters, and responsive layouts against the production build. |
| 14–16 | Add database access, session authentication, monitor ownership and validated CRUD. | Integration tests prove cross-account reads and writes are blocked and logout revokes the session. |
| 17–19 | Add the single worker, outbound security policy, check persistence, uptime/latency aggregates and availability incidents. | Rehearse a full local healthy → failing → recovering sequence and verify one open and one resolve event. |
| 20–21 | Connect the dashboard and incident timeline to persisted monitoring data. | Observe changes through polling, verify empty and stale states, and check the integrated dashboard at mobile and desktop widths. |
| 22 | Add latency rules and compare Scikit-learn Isolation Forest with the baseline. | Record a deterministic holdout comparison and prove the cold-start fallback. |
| 23–24 | Freeze feature work, run a clean-clone rehearsal, fix regressions and prepare a short walkthrough. | Save test output and a recording or screenshots. Show the incident timeline and explain the trade-offs. |

The critical path is authentication → safe check execution → incident persistence → dashboard. Keep optional explanations and alerts behind the release checklist. If the model comparison is inconclusive, demonstrate the rule-based path and report measured model behavior.

## End-to-end walkthrough

1. Start at the liveness flow and trace the request across Next.js and FastAPI.
2. Show the controlled target and distinguish the simulator's HTTP response from a persisted monitoring result.
3. Demonstrate a complete incident from scheduled probe to recovery when the later milestones are verified.
4. Explain how the DB handles duplicate writes, what uptime actually measures, and which anomaly cases require more evidence.

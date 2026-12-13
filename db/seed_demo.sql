-- Run only on a local demo database. The fixture account is disabled.
BEGIN;

INSERT INTO app_users (email, is_active)
VALUES ('demo-fixture@example.invalid', false)
ON CONFLICT (email) DO NOTHING;

INSERT INTO monitors (owner_id, name, target_url, enabled)
SELECT id, 'Demo Checkout', 'http://demo:8001/probe', false
FROM app_users
WHERE email = 'demo-fixture@example.invalid' AND NOT is_active
ON CONFLICT (owner_id, name) DO NOTHING;

WITH fixture_monitor AS (
    SELECT monitors.id
    FROM monitors JOIN app_users ON app_users.id = monitors.owner_id
    WHERE app_users.email = 'demo-fixture@example.invalid'
      AND NOT app_users.is_active AND monitors.name = 'Demo Checkout'
)
INSERT INTO check_results (monitor_id, scheduled_at, checked_at, latency_ms, status_code, outcome)
SELECT fixture_monitor.id, checks.slot, checks.slot, checks.latency, checks.status, checks.outcome
FROM fixture_monitor
CROSS JOIN (VALUES
    (TIMESTAMPTZ '2026-12-13 10:00:00+00', 88, 200, 'ok'),
    (TIMESTAMPTZ '2026-12-13 10:01:00+00', 95, 200, 'ok'),
    (TIMESTAMPTZ '2026-12-13 10:02:00+00', 1505, 200, 'ok'),
    (TIMESTAMPTZ '2026-12-13 10:03:00+00', 110, 503, 'http_error'),
    (TIMESTAMPTZ '2026-12-13 10:04:00+00', 104, 503, 'http_error'),
    (TIMESTAMPTZ '2026-12-13 10:05:00+00', 106, 503, 'http_error'),
    (TIMESTAMPTZ '2026-12-13 10:06:00+00', 89, 200, 'ok'),
    (TIMESTAMPTZ '2026-12-13 10:07:00+00', 86, 200, 'ok')
) AS checks(slot, latency, status, outcome)
ON CONFLICT (monitor_id, scheduled_at) DO NOTHING;

COMMIT;

-- Run after applying 001_initial.sql and loading seed_demo.sql twice.
BEGIN;
DO $$
DECLARE
    fixture_user bigint;
    fixture_monitor bigint;
    fixture_check bigint;
    second_monitor bigint;
    open_incident bigint;
BEGIN
    SELECT id INTO STRICT fixture_user FROM app_users WHERE email = 'demo-fixture@example.invalid';
    SELECT id INTO STRICT fixture_monitor FROM monitors
        WHERE owner_id = fixture_user AND name = 'Demo Checkout' AND NOT enabled;
    IF (SELECT count(*) FROM check_results WHERE monitor_id = fixture_monitor) <> 8 THEN
        RAISE EXCEPTION 'Expected exactly eight fixture samples after reseeding';
    END IF;

    SELECT id INTO STRICT fixture_check FROM check_results
        WHERE monitor_id = fixture_monitor AND scheduled_at = '2026-12-13 10:05:00+00';

    BEGIN
        INSERT INTO check_results (monitor_id, scheduled_at, checked_at, latency_ms, outcome)
        VALUES (fixture_monitor, '2026-12-13 10:05:00+00', now(), 0, 'timeout');
        RAISE EXCEPTION 'Duplicate check slot was accepted';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;

    BEGIN
        INSERT INTO check_results (monitor_id, scheduled_at, checked_at, latency_ms, outcome)
        VALUES (fixture_monitor, now(), now(), 0, 'ok');
        RAISE EXCEPTION 'A successful check was accepted without an HTTP status';
    EXCEPTION WHEN check_violation THEN NULL;
    END;

    INSERT INTO incidents (monitor_id, kind, opened_at) VALUES (fixture_monitor, 'availability', now())
    RETURNING id INTO open_incident;
    BEGIN
        INSERT INTO incidents (monitor_id, kind, opened_at) VALUES (fixture_monitor, 'availability', now());
        RAISE EXCEPTION 'Duplicate open incident was accepted';
    EXCEPTION WHEN unique_violation THEN NULL;
    END;

    INSERT INTO monitors (owner_id, name, target_url)
    VALUES (fixture_user, 'Schema test', 'https://example.invalid')
    RETURNING id INTO second_monitor;
    BEGIN
        INSERT INTO incident_events (monitor_id, incident_id, check_result_id, kind, created_at)
        VALUES (second_monitor, open_incident, fixture_check, 'opened', now());
        RAISE EXCEPTION 'An event linked records across monitors';
    EXCEPTION WHEN foreign_key_violation THEN NULL;
    END;

    INSERT INTO incident_events (monitor_id, incident_id, check_result_id, kind, created_at)
    VALUES (fixture_monitor, open_incident, fixture_check, 'opened', now());
END;
$$;
ROLLBACK;

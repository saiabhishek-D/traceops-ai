import asyncio
import logging
import os
from pathlib import Path
from dataclasses import dataclass
from datetime import datetime, timedelta
from uuid import uuid4

import httpx
from sqlalchemy import or_, select
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from .config import settings
from .db import engine, now
from .detection import Detector, Sample
from .incidents import update_automatic
from .models import Anomaly, Check, Monitor
from .probe import Probe, probe


logger = logging.getLogger("traceops.worker")
LEASE_SECONDS = 60
HISTORY_LIMIT = 192
HEARTBEAT = Path("/tmp/traceops-worker-heartbeat")


@dataclass(frozen=True)
class Claim:
    id: int
    token: str
    endpoint: str
    slot: datetime
    timeout_ms: int
    target_changed_at: datetime | None


def claim_due(limit: int) -> list[Claim]:
    timestamp = now()
    with Session(engine()) as db, db.begin():
        rows = db.scalars(select(Monitor).where(
            Monitor.enabled, Monitor.archived_at.is_(None), Monitor.next_check_at <= timestamp,
            or_(Monitor.lease_until.is_(None), Monitor.lease_until <= timestamp),
        ).order_by(Monitor.next_check_at, Monitor.id).limit(limit).with_for_update(skip_locked=True))
        claims = []
        for monitor in rows:
            token = uuid4().hex
            monitor.lease_token = token
            monitor.lease_until = timestamp + timedelta(seconds=LEASE_SECONDS)
            claims.append(Claim(monitor.id, token, monitor.target_url, monitor.next_check_at, monitor.timeout_ms, monitor.target_changed_at))
        return claims


def persist(claim: Claim, result: Probe, detector: Detector) -> bool:
    with Session(engine()) as db, db.begin():
        monitor = db.scalar(select(Monitor).where(Monitor.id == claim.id).with_for_update())
        if not monitor or monitor.archived_at or monitor.lease_token != claim.token or monitor.next_check_at != claim.slot:
            return False

        timestamp = now()
        interval = timedelta(seconds=monitor.interval_seconds)
        next_slot = claim.slot + interval
        if next_slot <= timestamp:
            next_slot = timestamp + interval
        if (not monitor.enabled or monitor.target_url != claim.endpoint or monitor.timeout_ms != claim.timeout_ms
                or monitor.target_changed_at != claim.target_changed_at):
            monitor.next_check_at = next_slot
            monitor.lease_token = None
            monitor.lease_until = None
            return False
        history_query = select(Check).where(Check.monitor_id == monitor.id, Check.outcome != "blocked")
        if monitor.target_changed_at:
            history_query = history_query.where(Check.checked_at >= monitor.target_changed_at)
        history = list(db.scalars(history_query.order_by(Check.checked_at.desc(), Check.id.desc()).limit(HISTORY_LIMIT)))
        previous_live = [item for item in history if item.source == "probe"]
        recorded = Check(
            monitor_id=monitor.id, scheduled_at=claim.slot, checked_at=timestamp, latency_ms=result.latency_ms,
            status_code=result.status_code, outcome=result.outcome, source="probe",
        )
        db.add(recorded)
        db.flush()

        model_key = f"{monitor.id}:{monitor.target_changed_at}"
        samples = [Sample(row.latency_ms, row.outcome == "ok", row.source == "seed") for row in reversed(history)]
        detection = detector.score(model_key, samples, Sample(result.latency_ms, result.outcome == "ok"))
        previous_anomaly = bool(previous_live and db.scalar(select(Anomaly.id).where(Anomaly.check_result_id == previous_live[0].id)))
        detail = None
        if detection:
            method = "Isolation Forest" if detection.method == "isolation_forest" else "median absolute deviation"
            detail = (
                f"Probe latency was {result.latency_ms} ms versus a {detection.expected} ms historical median. "
                f"{method} flagged this observation using {detection.history} earlier samples "
                f"({detection.seeded} seeded). Review check timing and upstream dependencies."
            )
            db.add(Anomaly(
                monitor_id=monitor.id, check_result_id=recorded.id, detected_at=timestamp,
                method=detection.method, score=detection.score, expected_ms=detection.expected,
                actual_ms=result.latency_ms, history_size=detection.history, seeded_history=detection.seeded,
                explanation=detail,
            ))
        sequence = (2 if previous_anomaly else 1) if detection else (-1 if previous_anomaly else 0)
        update_automatic(db, monitor, recorded, [recorded, *previous_live[:2]], detail, sequence)

        monitor.next_check_at = next_slot
        monitor.lease_token = None
        monitor.lease_until = None
        return True


async def execute_claim(client: httpx.AsyncClient, detector: Detector, claim: Claim) -> None:
    result = await probe(client, claim.endpoint, claim.timeout_ms, settings())
    if await asyncio.to_thread(persist, claim, result, detector):
        logger.info("monitor_id=%s outcome=%s latency_ms=%s", claim.id, result.outcome, result.latency_ms)


async def run_worker() -> None:
    concurrency = max(1, min(16, int(os.environ.get("TRACEOPS_WORKER_CONCURRENCY", "6"))))
    detector = Detector()
    # Each request has an independent TLS connection so connections pinned to
    # one host cannot be reused by another host on the same IP address.
    limits = httpx.Limits(max_connections=concurrency, max_keepalive_connections=0)
    async with httpx.AsyncClient(trust_env=False, follow_redirects=False, limits=limits) as client:
        tasks: set[asyncio.Task[None]] = set()
        try:
            while True:
                try:
                    if len(tasks) < concurrency:
                        claims = await asyncio.to_thread(claim_due, concurrency - len(tasks))
                        if os.name != "nt":
                            HEARTBEAT.touch()
                        tasks.update(asyncio.create_task(execute_claim(client, detector, claim)) for claim in claims)
                except SQLAlchemyError as exc:
                    logger.warning("Unable to claim monitors (%s)", type(exc).__name__)
                if not tasks:
                    await asyncio.sleep(2)
                    continue
                done, tasks = await asyncio.wait(tasks, timeout=2, return_when=asyncio.FIRST_COMPLETED)
                for task in done:
                    error = task.exception()
                    if error:
                        logger.error("Probe job failed (%s)", type(error).__name__)
        finally:
            for task in tasks:
                task.cancel()
            await asyncio.gather(*tasks, return_exceptions=True)


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    asyncio.run(run_worker())

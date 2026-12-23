"""Load explicitly seeded model history for one existing controlled demo monitor."""
import argparse
from datetime import timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .config import DEMO_ENDPOINT, settings
from .db import engine, now
from .models import Check, Monitor, User


def seed(email: str) -> int:
    if not settings().demo_probe_url:
        raise ValueError("Enable the controlled demo target before seeding")
    with Session(engine()) as db, db.begin():
        monitor = db.scalar(select(Monitor).join(User).where(
            User.email == email.lower().strip(), Monitor.target_url == DEMO_ENDPOINT, Monitor.archived_at.is_(None),
        ).order_by(Monitor.id).limit(1).with_for_update())
        if not monitor:
            raise ValueError("Create a demo://probe monitor in this workspace first")
        if db.scalar(select(func.count()).where(Check.monitor_id == monitor.id, Check.source == "seed")):
            return 0
        reference = now()
        if monitor.target_changed_at and monitor.target_changed_at > reference - timedelta(minutes=120):
            raise ValueError("Use a new controlled demo monitor for historical seeding")
        for index in range(80):
            timestamp = reference - timedelta(minutes=100 - index)
            db.add(Check(
                monitor_id=monitor.id, scheduled_at=timestamp, checked_at=timestamp, latency_ms=75 + (index * 13) % 31,
                status_code=200, outcome="ok", source="seed",
            ))
        return 80


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("email")
    args = parser.parse_args()
    print(f"Seeded samples inserted: {seed(args.email)}")

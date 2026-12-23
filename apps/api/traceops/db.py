from collections.abc import Iterator
from datetime import datetime, timezone
from functools import lru_cache
from os import environ

from sqlalchemy import create_engine
from sqlalchemy.engine import URL, make_url
from sqlalchemy.orm import Session

from .config import settings


def now() -> datetime:
    return datetime.now(timezone.utc)


def database_url() -> URL:
    raw = settings().database_url
    if not raw:
        if not environ.get("PGHOST"):
            raise RuntimeError("DATABASE_URL or PGHOST is required")
        return URL.create(
            "postgresql+psycopg", username=environ.get("PGUSER"), password=environ.get("PGPASSWORD"),
            host=environ["PGHOST"], port=int(environ.get("PGPORT", "5432")), database=environ.get("PGDATABASE"),
        )
    url = make_url(raw)
    if url.get_backend_name() not in {"postgresql", "postgres"}:
        raise RuntimeError("DATABASE_URL must use PostgreSQL")
    return url.set(drivername="postgresql+psycopg")


@lru_cache
def engine():
    return create_engine(database_url(), pool_pre_ping=True, pool_size=5, max_overflow=3, connect_args={"connect_timeout": 5})


def session() -> Iterator[Session]:
    with Session(engine(), expire_on_commit=False) as db:
        yield db

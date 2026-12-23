from dataclasses import dataclass
from functools import lru_cache
from os import environ
from urllib.parse import urlsplit


DEMO_ENDPOINT = "demo://probe"


@dataclass(frozen=True)
class Settings:
    database_url: str
    app_origin: str
    secure_cookie: bool
    allowed_hosts: frozenset[str]
    demo_probe_url: str | None
    invite_code: str | None


@lru_cache
def settings() -> Settings:
    origin = environ.get("TRACEOPS_APP_ORIGIN", "http://localhost:3000").rstrip("/")
    parsed = urlsplit(origin)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname or parsed.path or parsed.query or parsed.fragment or parsed.username:
        raise RuntimeError("TRACEOPS_APP_ORIGIN must be a web origin")
    if parsed.scheme == "http" and parsed.hostname not in {"localhost", "127.0.0.1"}:
        raise RuntimeError("HTTPS is required for a non-local origin")
    return Settings(
        database_url=environ.get("DATABASE_URL", ""),
        app_origin=origin,
        secure_cookie=parsed.scheme == "https",
        allowed_hosts=frozenset(
            host.strip().lower().rstrip(".").encode("idna").decode("ascii")
            for host in environ.get("TRACEOPS_ALLOWED_HOSTS", "").split(",") if host.strip()
        ),
        demo_probe_url=environ.get("TRACEOPS_DEMO_PROBE_URL") or None,
        invite_code=environ.get("TRACEOPS_INVITE_CODE") or None,
    )

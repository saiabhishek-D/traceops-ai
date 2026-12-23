import hashlib
import secrets
from datetime import timedelta
from functools import lru_cache

from argon2 import PasswordHasher
from argon2.exceptions import VerificationError, InvalidHashError
from fastapi import Depends, HTTPException, Request, Response
from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from .config import settings
from .db import now, session
from .models import LoginSession, RateBucket, User


COOKIE = "traceops_session"
SESSION_AGE = timedelta(hours=12)
hasher = PasswordHasher(time_cost=3, memory_cost=32768, parallelism=2)


def digest(value: str) -> bytes:
    return hashlib.sha256(value.encode()).digest()


@lru_cache
def dummy_hash() -> str:
    return hasher.hash(secrets.token_urlsafe(32))


def valid_password(stored: str | None, password: str) -> bool:
    try:
        match = hasher.verify(stored or dummy_hash(), password)
        return bool(stored and match)
    except (VerificationError, InvalidHashError):
        return False


def check_origin(request: Request) -> None:
    if request.method not in {"GET", "HEAD", "OPTIONS"} and request.headers.get("origin") != settings().app_origin:
        raise HTTPException(403, "Request origin is not allowed")


def throttle(db: Session, email: str) -> None:
    bucket = int(now().timestamp()) // 300
    allowed = True
    for scope, limit in [("global", 120), (digest(email).hex(), 8)]:
        query = insert(RateBucket).values(scope=scope, bucket=bucket, attempts=1)
        query = query.on_conflict_do_update(
            index_elements=[RateBucket.scope, RateBucket.bucket],
            set_={"attempts": RateBucket.attempts + 1},
            where=RateBucket.attempts < limit,
        ).returning(RateBucket.attempts)
        if db.scalar(query) is None:
            allowed = False
            break
    db.execute(delete(RateBucket).where(RateBucket.bucket < bucket - 1))
    db.commit()
    if not allowed:
        raise HTTPException(429, "Too many authentication attempts. Try again shortly.", headers={"Retry-After": "300"})


def issue_session(db: Session, user: User, response: Response) -> None:
    token = secrets.token_urlsafe(32)
    issued = now()
    db.execute(delete(LoginSession).where(LoginSession.user_id == user.id, LoginSession.expires_at <= issued))
    db.add(LoginSession(token_digest=digest(token), user_id=user.id, created_at=issued, expires_at=issued + SESSION_AGE))
    db.commit()
    response.set_cookie(COOKIE, token, max_age=int(SESSION_AGE.total_seconds()), secure=settings().secure_cookie, httponly=True, samesite="strict")


def signed_in(request: Request, db: Session = Depends(session)) -> User:
    token = request.cookies.get(COOKIE, "")
    if 40 <= len(token) <= 64:
        user = db.scalar(select(User).join(LoginSession).where(
            LoginSession.token_digest == digest(token), LoginSession.expires_at > now(), User.is_active,
        ))
        if user:
            return user
    raise HTTPException(401, "Sign in to access your workspace")

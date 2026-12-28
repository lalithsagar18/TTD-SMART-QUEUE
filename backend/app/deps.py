"""Shared request helpers: the database, who is calling, and what their role allows."""

from __future__ import annotations

from collections.abc import Callable, Iterator

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from . import clock
from .config import Config
from .errors import ApiError
from .models import Account, LoginSession
from .security import new_token, token_hash


def get_config(request: Request) -> Config:
    return request.app.state.config


def get_db(request: Request) -> Iterator[Session]:
    with request.app.state.sessions() as session:
        yield session


def client_ip(request: Request) -> str:
    """The caller's address, for rate limits.

    A host's proxy adds the real address to the END of X-Forwarded-For. Anything before that
    came from the caller and could be made up, so only the last TRUSTED_PROXY_HOPS count.
    """
    hops = request.app.state.config.proxy_hops
    if hops:
        chain = [part.strip() for part in request.headers.get("x-forwarded-for", "").split(",") if part.strip()]
        if len(chain) >= hops:
            return chain[-hops]
    return request.client.host if request.client else "unknown"


def bearer(request: Request) -> str | None:
    scheme, _, token = request.headers.get("authorization", "").partition(" ")
    return token.strip() if scheme.lower() == "bearer" and token.strip() else None


def account_for_token(db: Session, token: str) -> Account | None:
    session = db.get(LoginSession, token_hash(token))
    if session is None or session.expires_at < clock.now_ms():
        return None
    account = db.get(Account, session.account_id)
    return account if account and account.active else None


def start_session(db: Session, config: Config, account: Account) -> str:
    hours = config.pilgrim_session_hours if account.role == "pilgrim" else config.worker_session_hours
    token = new_token()
    db.query(LoginSession).filter(LoginSession.expires_at < clock.now_ms()).delete()
    db.add(LoginSession(token_hash=token_hash(token), account_id=account.id, expires_at=clock.now_ms() + hours * 3_600_000))
    return token


def optional_account(request: Request, db: Session = Depends(get_db)) -> Account | None:
    """None without a token; an error for a token that no longer works, so the screen signs out."""
    token = bearer(request)
    if token is None:
        return None
    account = account_for_token(db, token)
    if account is None:
        raise ApiError(401, "signed_out", "Your sign-in has ended. Sign in again.")
    return account


def require(*roles: str) -> Callable[..., Account]:
    def check(account: Account | None = Depends(optional_account)) -> Account:
        if account is None:
            raise ApiError(401, "signed_out", "Sign in first.")
        if account.role not in roles:
            raise ApiError(403, "forbidden", "Your sign-in does not allow this.")
        return account

    return check

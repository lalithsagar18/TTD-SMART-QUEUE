"""Shared request helpers: the database, who is calling, and what their role allows."""

from __future__ import annotations

from collections.abc import Callable, Iterator

from fastapi import BackgroundTasks, Depends, Request
from sqlalchemy import update
from sqlalchemy.orm import Session

from . import clock
from .config import Config
from .errors import ApiError
from .models import Account, LoginSession, QueueSettings
from .security import keyed_hash, new_token, token_hash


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


def device_hash(config: Config, key: str) -> str | None:
    """A short stand-in for the random value a browser sends. Only the demo uses it."""
    return keyed_hash(config.secret_key, f"device:{key}")[:16] if key and config.demo_mode else None


def session_for_token(db: Session, token: str, demo_mode: bool) -> tuple[Account, LoginSession] | None:
    session = db.get(LoginSession, token_hash(token))
    if session is None or session.expires_at < clock.now_ms():
        return None
    if session.demo and not demo_mode:
        return None
    account = db.get(Account, session.account_id)
    return (account, session) if account and account.active else None


def account_for_token(db: Session, token: str, demo_mode: bool) -> Account | None:
    found = session_for_token(db, token, demo_mode)
    return found[0] if found else None


def start_session(db: Session, config: Config, account: Account, device_key: str = "") -> str:
    hours = config.pilgrim_session_hours if account.role == "pilgrim" else config.worker_session_hours
    token = new_token()
    db.query(LoginSession).filter(LoginSession.expires_at < clock.now_ms()).delete()
    db.add(
        LoginSession(
            token_hash=token_hash(token),
            account_id=account.id,
            expires_at=clock.now_ms() + hours * 3_600_000,
            demo=config.demo_mode,
            device=device_hash(config, device_key),
        )
    )
    return token


def signed_in(request: Request, db: Session, config: Config) -> Account | None:
    """None without a token; an error for a token that no longer works, so the screen signs out."""
    token = bearer(request)
    if token is None:
        return None
    found = session_for_token(db, token, config.demo_mode)
    if found is None:
        raise ApiError(401, "signed_out", "Your sign-in has ended. Sign in again.")
    account, session = found
    request.state.device = session.device
    return account


def optional_account(
    request: Request, db: Session = Depends(get_db), config: Config = Depends(get_config)
) -> Account | None:
    """`signed_in` for routes that take it as a dependency."""
    account = signed_in(request, db, config)
    # Give the database connection back before the route waits for a free worker. Requests that keep one
    # while they wait can take every connection, and then none of them can move.
    db.commit()
    return account


def device_of(request: Request) -> str | None:
    """The browser behind the current sign-in, in demo mode."""
    return getattr(request.state, "device", None)


def require(*roles: str) -> Callable[..., Account]:
    def check(account: Account | None = Depends(optional_account)) -> Account:
        if account is None:
            raise ApiError(401, "signed_out", "Sign in first.")
        if account.role not in roles:
            raise ApiError(403, "forbidden", "Your sign-in does not allow this.")
        return account

    return check


def notify(request: Request, tasks: BackgroundTasks, **who) -> None:
    """Record that something changed, then tell the screens it concerns. Call after committing."""
    with request.app.state.sessions() as db:
        db.execute(update(QueueSettings).where(QueueSettings.id == 1).values(revision=QueueSettings.revision + 1))
        db.commit()
    tasks.add_task(request.app.state.hub.ping, **who)

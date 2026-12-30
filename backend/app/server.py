"""Builds the app: database, API, live updates and the website, all on one address."""

from __future__ import annotations

import logging
import mimetypes
from contextlib import asynccontextmanager

from alembic import command
from alembic.config import Config as AlembicConfig
from fastapi import Depends, FastAPI, Request, WebSocket
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select, text
from sqlalchemy.orm import Session, sessionmaker

from . import assistant, clock
from .api import admin, auth, checkin, helper, pilgrim, staff
from .config import BACKEND_DIR, Config
from .db import make_engine, setup_lock
from .deps import device_of, get_config, get_db, optional_account
from .errors import ApiError
from .limits import BodyLimit, RateLimiter
from .live import Hub
from .models import Account, QueueSettings
from .security import keyed_hash
from .seed import ensure_base
from .state import snapshot

log = logging.getLogger("ttdsq")
mimetypes.add_type("application/manifest+json", ".webmanifest")

MAX_BODY = 64 * 1024
# only Google Fonts comes from elsewhere; inline styles are how React positions things
PAGE_POLICY = (
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
    "font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; "
    "connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
)


def migrate(database_url: str) -> None:
    """Bring the database up to the current tables."""
    alembic = AlembicConfig()
    alembic.set_main_option("script_location", str(BACKEND_DIR / "migrations"))
    alembic.set_main_option("sqlalchemy.url", database_url.replace("%", "%%"))
    command.upgrade(alembic, "head")


def create_app(config: Config) -> FastAPI:
    engine = make_engine(config.database_url)
    sessions = sessionmaker(engine, expire_on_commit=False)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        with setup_lock(engine):
            migrate(config.database_url)
            with sessions() as db:
                ensure_base(db, config)
        if config.demo_mode:
            log.warning("DEMO MODE: anyone with the link can sign in as any role. Use made-up data only.")
        yield
        engine.dispose()

    app = FastAPI(
        title="TTD Smart Queue (concept demo)",
        lifespan=lifespan,
        docs_url="/api/docs" if config.api_docs else None,
        openapi_url="/api/openapi.json" if config.api_docs else None,
        redoc_url=None,
    )
    app.state.config = config
    app.state.sessions = sessions
    app.state.hub = Hub(config.demo_mode)
    app.state.limiter = RateLimiter(postgres=engine.dialect.name == "postgresql")
    app.state.helper = assistant.make_client() if config.helper_on else None

    app.add_middleware(BodyLimit, limit=MAX_BODY)

    @app.middleware("http")
    async def guard(request: Request, call_next):
        # a NUL character in an address would reach the database, which refuses it with a crash
        if "\x00" in request.url.path or any("\x00" in value for value in request.query_params.values()):
            response = JSONResponse({"detail": {"code": "invalid", "message": "That address is not valid."}}, status_code=400)
        else:
            response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "same-origin"
        response.headers["Permissions-Policy"] = "camera=(self), microphone=(self), geolocation=()"
        if request.url.path.startswith("/api/"):
            response.headers["Cache-Control"] = "no-store"
        return response

    @app.exception_handler(ApiError)
    async def api_error(_request: Request, error: ApiError):
        return JSONResponse({"detail": {"code": error.code, "message": error.message}}, status_code=error.status)

    @app.exception_handler(RequestValidationError)
    async def invalid(_request: Request, error: RequestValidationError):
        first = error.errors()[0]
        field = ".".join(str(part) for part in first["loc"] if part != "body")
        message = f"{field}: {first['msg']}" if field else first["msg"]
        return JSONResponse({"detail": {"code": "invalid", "message": message}}, status_code=422)

    for module in (auth, pilgrim, staff, admin, checkin, helper):
        app.include_router(module.router)

    @app.get("/api/health", tags=["health"])
    def health(db: Session = Depends(get_db)):
        db.execute(text("SELECT 1"))  # healthy only if the database answers too
        return {"status": "ok", "demo": config.demo_mode, "helper": app.state.helper is not None}

    @app.get("/api/state", tags=["state"])
    def state(
        request: Request,
        account: Account | None = Depends(optional_account),
        db: Session = Depends(get_db),
        settings: Config = Depends(get_config),
    ):
        # screens ask every few seconds; answer "nothing new" without reading everything again.
        # The minute is in the tag because waits and pass times move on by themselves.
        revision = db.scalar(select(QueueSettings.revision).where(QueueSettings.id == 1))
        who = f"{account.id if account else ''}:{device_of(request) or ''}"
        tag = '"' + keyed_hash(settings.secret_key, f"{revision}:{clock.now_ms() // 60_000}:{who}")[:24] + '"'
        if request.headers.get("if-none-match", "").removeprefix("W/") == tag:
            return Response(status_code=304, headers={"ETag": tag})
        return JSONResponse(snapshot(db, settings, account, device_of(request)), headers={"ETag": tag})

    @app.websocket("/api/live")
    async def live(socket: WebSocket):
        await app.state.hub.serve(socket, sessions)

    _serve_website(app, config)
    return app


def _serve_website(app: FastAPI, config: Config) -> None:
    dist = config.frontend_dist.resolve()
    index = dist / "index.html"
    if not index.is_file():
        log.warning("No built website at %s. Only the API is served; run `npm run build` in frontend/.", dist)
        return
    app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def website(path: str):
        if path == "api" or path.startswith("api/"):
            raise ApiError(404, "not_found", "Not found.")
        # never let an address that looks like a disk or network path reach the disk
        if path and not path.startswith(("/", "\\")) and ":" not in path:
            file = (dist / path).resolve()
            if file.is_relative_to(dist) and file.is_file():
                return FileResponse(file)
        # every other address is a screen of the single-page app
        return FileResponse(index, headers={"Content-Security-Policy": PAGE_POLICY, "Cache-Control": "no-cache"})

"""Builds the app: database, API, live updates and the website, all on one address."""

from __future__ import annotations

import logging
import mimetypes
from contextlib import asynccontextmanager

from alembic import command
from alembic.config import Config as AlembicConfig
from fastapi import Depends, FastAPI, Request, WebSocket
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select, text
from sqlalchemy.orm import Session, sessionmaker
from starlette.datastructures import MutableHeaders, QueryParams

from . import assistant, clock
from .api import admin, auth, checkin, helper, pilgrim, staff, weather
from .config import BACKEND_DIR, Config
from .db import make_engine, setup_lock
from .deps import device_of, get_db, signed_in
from .errors import ApiError
from .limits import BodyLimit, RateLimiter
from .live import Hub
from .models import QueueSettings
from .security import keyed_hash
from .seed import ensure_base
from .state import snapshot

log = logging.getLogger("ttdsq")
mimetypes.add_type("application/manifest+json", ".webmanifest")

MAX_BODY = 64 * 1024
# only Google comes from elsewhere: its fonts, and its sign-in button with the pictures of those who use it.
# Inline styles are how React positions things
PAGE_POLICY = (
    "default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; "
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style; "
    "font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob: https://*.googleusercontent.com; "
    "media-src 'self' blob:; connect-src 'self' https://accounts.google.com/gsi/; "
    "frame-src https://accounts.google.com/gsi/; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"
)


class SafeHeaders:
    """Adds the security headers to every answer, and turns away addresses the database cannot take.

    Written as plain ASGI: it sits in front of every poll, and the decorator kind costs as much as the poll.
    """

    def __init__(self, app) -> None:
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        api = scope["path"].startswith("/api/")

        async def with_headers(message):
            if message["type"] == "http.response.start":
                headers = MutableHeaders(scope=message)
                headers["X-Content-Type-Options"] = "nosniff"
                headers["X-Frame-Options"] = "DENY"
                # Google's button checks which site it is on; other sites are told no more than our address
                headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
                headers["Permissions-Policy"] = "camera=(self), microphone=(self), geolocation=()"
                if api:
                    headers["Cache-Control"] = "no-store"
            await send(message)

        # a NUL character in an address would reach the database, which refuses it with a crash
        query = QueryParams(scope["query_string"]).values()
        if "\x00" in scope["path"] or any("\x00" in value for value in query):
            refusal = {"detail": {"code": "invalid", "message": "That address is not valid."}}
            return await JSONResponse(refusal, status_code=400)(scope, receive, with_headers)
        await self.app(scope, receive, with_headers)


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

    app.add_middleware(SafeHeaders)

    @app.exception_handler(ApiError)
    async def api_error(_request: Request, error: ApiError):
        return JSONResponse({"detail": {"code": error.code, "message": error.message}}, status_code=error.status)

    @app.exception_handler(RequestValidationError)
    async def invalid(_request: Request, error: RequestValidationError):
        first = error.errors()[0]
        field = ".".join(str(part) for part in first["loc"] if part != "body")
        message = f"{field}: {first['msg']}" if field else first["msg"]
        return JSONResponse({"detail": {"code": "invalid", "message": message}}, status_code=422)

    for module in (auth, pilgrim, staff, admin, checkin, helper, weather):
        app.include_router(module.router)

    @app.get("/api/health", tags=["health"])
    def health(db: Session = Depends(get_db)):
        db.execute(text("SELECT 1"))  # healthy only if the database answers too
        return {"status": "ok", "demo": config.demo_mode, "helper": app.state.helper is not None}

    def read_state(request: Request) -> Response:
        with sessions() as db:
            account = signed_in(request, db, config)  # the connection stays: this is all one trip
            # screens ask every few seconds; answer "nothing new" without reading everything again.
            # The minute is in the tag because waits and pass times move on by themselves.
            revision = db.scalar(select(QueueSettings.revision).where(QueueSettings.id == 1))
            who = f"{account.id if account else ''}:{device_of(request) or ''}"
            tag = '"' + keyed_hash(config.secret_key, f"{revision}:{clock.now_ms() // 60_000}:{who}")[:24] + '"'
            if request.headers.get("if-none-match", "").removeprefix("W/") == tag:
                return Response(status_code=304, headers={"ETag": tag})
            return JSONResponse(snapshot(db, config, account, device_of(request)), headers={"ETag": tag})

    @app.get("/api/state", tags=["state"])
    async def state(request: Request):
        # one trip to a worker thread for the whole poll, the most frequent request there is
        return await run_in_threadpool(read_state, request)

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

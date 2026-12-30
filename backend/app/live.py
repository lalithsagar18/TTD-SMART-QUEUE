"""Live updates. The server only says "something changed"; each screen then asks again
for what it is allowed to see, so no private data travels over the socket."""

from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass

from fastapi import WebSocket, WebSocketDisconnect
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.orm import Session, sessionmaker

from .deps import account_for_token

MAX_CLIENTS = 1000


@dataclass(frozen=True)
class Listener:
    role: str | None = None
    account_id: str | None = None


class Hub:
    def __init__(self, demo_mode: bool = False) -> None:
        self.clients: dict[WebSocket, Listener] = {}
        self.demo_mode = demo_mode

    def _who(self, sessions: sessionmaker[Session], token: str) -> Listener:
        with sessions() as db:
            account = account_for_token(db, token, self.demo_mode)
            return Listener(account.role, account.id) if account else Listener()

    async def serve(self, socket: WebSocket, sessions: sessionmaker[Session]) -> None:
        if len(self.clients) >= MAX_CLIENTS:
            await socket.close(code=1013)
            return
        await socket.accept()
        try:
            # the first message says who this is; it is not put in the address, which gets logged
            hello = json.loads(await asyncio.wait_for(socket.receive_text(), timeout=10))
            token = hello.get("token") if isinstance(hello, dict) else None
            listener = Listener()
            if isinstance(token, str):
                # off the event loop: a slow database must not stall every other connection
                listener = await run_in_threadpool(self._who, sessions, token)
            self.clients[socket] = listener
            await socket.send_json({"type": "ready"})
            while True:
                await socket.receive_text()
        except (WebSocketDisconnect, asyncio.TimeoutError, ValueError, KeyError, RuntimeError):
            pass
        finally:
            self.clients.pop(socket, None)

    async def _tell(self, socket: WebSocket) -> None:
        try:
            await asyncio.wait_for(socket.send_json({"type": "changed"}), timeout=2)
        except Exception:  # a dead connection must not stop the others
            self.clients.pop(socket, None)

    async def ping(self, *, everyone: bool = False, roles: tuple[str, ...] = (), account_id: str | None = None) -> None:
        """Tell the screens this change concerns to refresh."""
        targets = [
            socket
            for socket, listener in list(self.clients.items())
            if everyone or listener.role in roles or (account_id and listener.account_id == account_id)
        ]
        await asyncio.gather(*(self._tell(socket) for socket in targets))

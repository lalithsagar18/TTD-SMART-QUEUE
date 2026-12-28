"""Live updates. The server only says "something changed"; each screen then asks again
for what it is allowed to see, so no private data travels over the socket."""

from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass

from fastapi import WebSocket, WebSocketDisconnect
from sqlalchemy.orm import Session, sessionmaker

from .deps import account_for_token

MAX_CLIENTS = 1000


@dataclass(frozen=True)
class Listener:
    role: str | None = None
    account_id: str | None = None


class Hub:
    def __init__(self) -> None:
        self.clients: dict[WebSocket, Listener] = {}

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
                with sessions() as db:
                    account = account_for_token(db, token)
                    if account:
                        listener = Listener(account.role, account.id)
            self.clients[socket] = listener
            await socket.send_json({"type": "ready"})
            while True:
                await socket.receive_text()
        except (WebSocketDisconnect, asyncio.TimeoutError, ValueError, KeyError, RuntimeError):
            pass
        finally:
            self.clients.pop(socket, None)

    async def ping(self, *, everyone: bool = False, roles: tuple[str, ...] = (), account_id: str | None = None) -> None:
        """Tell the screens this change concerns to refresh."""
        for socket, listener in list(self.clients.items()):
            if everyone or listener.role in roles or (account_id and listener.account_id == account_id):
                try:
                    await asyncio.wait_for(socket.send_json({"type": "changed"}), timeout=5)
                except Exception:  # a dead connection must not stop the others
                    self.clients.pop(socket, None)

from fastapi import WebSocket
from typing import List, Dict, Set
import json
import logging

logger = logging.getLogger(__name__)

class ConnectionManager:
    def __init__(self):
        # active connections: general list
        self.active_connections: List[WebSocket] = []
        # user specific connections: user_id -> set of WebSockets
        self.user_connections: Dict[int, Set[WebSocket]] = {}
        # role specific connections: role -> set of WebSockets
        self.role_connections: Dict[str, Set[WebSocket]] = {
            "DEVOTEE": set(),
            "STAFF": set(),
            "ADMIN": set()
        }

    async def connect(self, websocket: WebSocket, user_id: int = None, role: str = None):
        await websocket.accept()
        self.active_connections.append(websocket)
        
        if user_id:
            if user_id not in self.user_connections:
                self.user_connections[user_id] = set()
            self.user_connections[user_id].add(websocket)
            
        if role and role in self.role_connections:
            self.role_connections[role].add(websocket)
            
        logger.info(f"WebSocket connected. User: {user_id}, Role: {role}. Active count: {len(self.active_connections)}")

    def disconnect(self, websocket: WebSocket, user_id: int = None, role: str = None):
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
            
        if user_id and user_id in self.user_connections:
            if websocket in self.user_connections[user_id]:
                self.user_connections[user_id].remove(websocket)
                if not self.user_connections[user_id]:
                    del self.user_connections[user_id]
                    
        if role and role in self.role_connections:
            if websocket in self.role_connections[role]:
                self.role_connections[role].remove(websocket)
                
        logger.info(f"WebSocket disconnected. Active count: {len(self.active_connections)}")

    async def send_personal_message(self, message: dict, user_id: int):
        if user_id in self.user_connections:
            dead_sockets = []
            for connection in self.user_connections[user_id]:
                try:
                    await connection.send_json(message)
                except Exception:
                    dead_sockets.append(connection)
            
            # Clean up dead sockets
            for socket in dead_sockets:
                self.disconnect(socket, user_id=user_id)

    async def broadcast(self, message: dict):
        dead_sockets = []
        for connection in self.active_connections:
            try:
                await connection.send_json(message)
            except Exception:
                dead_sockets.append(connection)
                
        for socket in dead_sockets:
            # Try to disconnect from lists
            self.disconnect(socket)

    async def broadcast_to_role(self, message: dict, role: str):
        if role in self.role_connections:
            dead_sockets = []
            for connection in self.role_connections[role]:
                try:
                    await connection.send_json(message)
                except Exception:
                    dead_sockets.append(connection)
                    
            for socket in dead_sockets:
                self.disconnect(socket, role=role)

# Global connection manager instance
manager = ConnectionManager()

"""One error shape for the whole API: {"detail": {"code": ..., "message": ...}}.

The screens translate by `code`; `message` is the English fallback.
"""

from __future__ import annotations


class ApiError(Exception):
    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message

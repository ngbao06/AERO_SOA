import uuid
from contextvars import ContextVar
from typing import Callable

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware

REQUEST_ID_CTX_KEY = "request_id"
_request_id_ctx_var: ContextVar[str] = ContextVar(REQUEST_ID_CTX_KEY, default="")


def get_request_id() -> str:
    """Return the current request ID from context or generate one."""
    req_id = _request_id_ctx_var.get()
    if not req_id:
        req_id = f"req_{uuid.uuid4().hex[:12]}"
        _request_id_ctx_var.set(req_id)
    return req_id


class RequestIdMiddleware(BaseHTTPMiddleware):
    """FastAPI middleware to extract or generate X-Request-Id header."""

    async def dispatch(self, request: Request, call_next: Callable) -> Response:
        req_id = request.headers.get("X-Request-Id") or f"req_{uuid.uuid4().hex[:12]}"
        token = _request_id_ctx_var.set(req_id)
        try:
            response = await call_next(request)
            response.headers["X-Request-Id"] = req_id
            return response
        finally:
            _request_id_ctx_var.reset(token)

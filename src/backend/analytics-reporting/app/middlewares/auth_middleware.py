from datetime import datetime, timezone
from typing import Optional
from uuid import UUID, uuid4

import httpx
from fastapi import HTTPException, Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware

from app.core.config import settings


class AuthUser:
    def __init__(self, user_id: Optional[UUID], roles: list[str]):
        self.user_id = user_id
        self.roles = roles

    def is_admin(self) -> bool:
        return "ADMIN" in [role.upper() for role in self.roles]


class AuthMiddleware(BaseHTTPMiddleware):
    async def verify_bearer(self, authorization: str, request_id: str) -> AuthUser:
        scheme, _, token = authorization.partition(" ")
        if scheme.lower() != "bearer" or not token or len(token) > 8192:
            raise HTTPException(401, "Invalid Bearer token.")
        try:
            async with httpx.AsyncClient(timeout=3, follow_redirects=False) as client:
                response = await client.get(
                    settings.IDENTITY_VERIFY_URL,
                    headers={"Authorization": authorization, "X-Request-Id": request_id},
                )
            if response.status_code in (401, 403):
                raise HTTPException(response.status_code, "Token verification failed.")
            if response.status_code != 200:
                raise HTTPException(503, "Identity verification is unavailable.")
            body = response.json()
            if not isinstance(body, dict) or body.get("success") is not True:
                raise ValueError("Invalid verification response")
            data = body["data"]
            user_id = UUID(data["userId"])
            roles = data.get("roles") or [data["role"]]
            if not isinstance(roles, list) or not all(isinstance(role, str) for role in roles):
                raise ValueError("Invalid verified roles")
            return AuthUser(user_id, roles)
        except (httpx.HTTPError, ValueError, KeyError, TypeError) as error:
            raise HTTPException(503, "Identity verification is unavailable.") from error

    async def dispatch(self, request: Request, call_next):
        try:
            request_id = str(UUID(request.headers.get("x-request-id", "")))
        except ValueError:
            request_id = str(uuid4())
        request.state.request_id = request_id
        request.state.user = AuthUser(None, [])
        # Identity validates the signature, expiry, revocation and current role.
        # Unauthenticated X-User-* headers never grant identity or permissions.
        authorization = request.headers.get("authorization")
        if authorization:
            try:
                request.state.user = await self.verify_bearer(authorization, request_id)
            except HTTPException as error:
                codes = {401: "AUTHENTICATION_REQUIRED", 403: "FORBIDDEN"}
                response = JSONResponse(status_code=error.status_code, content={
                    "success": False, "message": error.detail, "data": None,
                    "error": {"code": codes.get(error.status_code, "HTTP_EXCEPTION"), "details": []},
                    "timestamp": datetime.now(timezone.utc).isoformat(), "requestId": request_id,
                })
                response.headers["X-Request-Id"] = request_id
                return response
        response = await call_next(request)
        response.headers["X-Request-Id"] = request_id
        return response


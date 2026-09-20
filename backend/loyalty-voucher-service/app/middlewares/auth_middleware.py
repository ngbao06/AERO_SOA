from fastapi import Request, status
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware
from typing import Optional
from uuid import UUID
import uuid

class AuthUser:
    def __init__(self, user_id: Optional[UUID], roles: list[str]):
        self.user_id = user_id
        self.roles = roles

    def is_admin(self) -> bool:
        return "ADMIN" in [r.upper() for r in self.roles]

class AuthMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        x_request_id = request.headers.get("x-request-id") or str(uuid.uuid4())
        request.state.request_id = x_request_id

        # Parse user info from headers
        x_user_id = request.headers.get("x-user-id")
        x_user_roles = request.headers.get("x-user-roles", "")

        user_id = None
        if x_user_id:
            try:
                user_id = UUID(x_user_id)
            except ValueError:
                return JSONResponse(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    content={
                        "success": False,
                        "message": "Invalid X-User-Id format",
                        "error": {"code": "VALIDATION_ERROR", "details": []},
                        "requestId": x_request_id
                    }
                )

        roles = [r.strip() for r in x_user_roles.split(",") if r.strip()]
        request.state.user = AuthUser(user_id=user_id, roles=roles)
        
        response = await call_next(request)
        response.headers["X-Request-Id"] = x_request_id
        return response

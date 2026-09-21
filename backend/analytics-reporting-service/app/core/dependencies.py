from fastapi import Request, HTTPException, status
from typing import Optional
import uuid
from app.middlewares.auth_middleware import AuthUser

def get_request_id(request: Request) -> str:
    return getattr(request.state, "request_id", str(uuid.uuid4()))

def get_current_user(request: Request) -> AuthUser:
    return getattr(request.state, "user", None)

def require_auth(request: Request) -> AuthUser:
    user = getattr(request.state, "user", None)
    if not user or not user.user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Missing X-User-Id header."
        )
    return user

def require_admin(request: Request) -> AuthUser:
    user = require_auth(request)
    if not user.is_admin():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Admin permission required."
        )
    return user

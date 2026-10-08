from fastapi import Request, HTTPException, status
from typing import Optional
from app.middlewares.auth_middleware import AuthUser

def get_request_id(request: Request) -> str:
    return request.state.request_id

def get_current_user(request: Request) -> AuthUser:
    return request.state.user

def require_auth(request: Request) -> AuthUser:
    user = request.state.user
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

def require_internal(request: Request) -> bool:
    if request.headers.get("x-internal-service") != "true":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Internal service credential required."
        )
    return True

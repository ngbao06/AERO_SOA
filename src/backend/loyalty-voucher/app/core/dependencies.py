from fastapi import Request, HTTPException, status
from app.middlewares.auth_middleware import AuthUser
from app.core.config import settings
from secrets import compare_digest

def get_request_id(request: Request) -> str:
    return request.state.request_id

def get_current_user(request: Request) -> AuthUser:
    return request.state.user

def require_auth(request: Request) -> AuthUser:
    user = request.state.user
    if not user or not user.user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. A valid Bearer token is required."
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
    """
    Authenticate inter-service internal calls (e.g. Saga Orchestrator or Booking Service).
    Requires valid internal credentials:
    1. Configured internal secret (X-Internal-Key), OR
    2. Authenticated ADMIN / SYSTEM token WITH X-Internal-Service: true marker.
    Never allows internal access solely based on X-Internal-Service: true, X-Service-Name, or User-Agent.
    """
    internal_header = (request.headers.get("x-internal-service") or "").strip().lower()
    internal_key = (request.headers.get("x-internal-key") or request.headers.get("x-service-key") or "").strip()
    user = getattr(request.state, "user", None)

    # 1. Valid shared internal secret
    configured_secret = settings.INTERNAL_SERVICE_SECRET
    if (internal_key and configured_secret and
            compare_digest(internal_key.encode(), configured_secret.get_secret_value().encode())):
        return True

    # 2. Authenticated Admin / System user accompanied by internal marker
    if internal_header == "true" and user and (user.is_admin() or "SYSTEM" in user.roles):
        return True

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Forbidden: Internal endpoint requires valid internal credentials."
    )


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
    Requires a named service and the configured X-Internal-Secret.
    """
    internal_service = (request.headers.get("x-internal-service") or "").strip()
    internal_secret = (request.headers.get("x-internal-secret") or "").strip()

    # 1. Valid shared internal secret
    configured_secret = settings.INTERNAL_SERVICE_SECRET
    if (internal_service and internal_secret and configured_secret and
            compare_digest(internal_secret.encode(), configured_secret.get_secret_value().encode())):
        return True

    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Forbidden: Internal endpoint requires valid internal credentials."
    )


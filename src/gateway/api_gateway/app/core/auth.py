from pathlib import Path
from typing import Optional, Set, Tuple

import jwt

from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions.base import ErrorCode
from src.gateway.api_gateway.app.core.config import settings

# Cached public key
_PUBLIC_KEY: Optional[str] = None


def get_jwt_public_key() -> str:
    global _PUBLIC_KEY
    if _PUBLIC_KEY:
        return _PUBLIC_KEY

    key_path = Path(settings.JWT_PUBLIC_KEY_PATH)
    if not key_path.is_absolute():
        key_path = Path(__file__).resolve().parents[5] / settings.JWT_PUBLIC_KEY_PATH

    if key_path.exists():
        _PUBLIC_KEY = key_path.read_text(encoding="utf-8")
        return _PUBLIC_KEY

    # Fallback to dev secret if key file not found
    return "aero-insecure-dev-secret-key-replace-in-prod"


PUBLIC_PATHS: Set[Tuple[str, str]] = {
    ("POST", "/api/v1/auth/register"),
    ("POST", "/api/v1/auth/verify-email"),
    ("POST", "/api/v1/auth/login"),
    ("GET", "/api/v1/auth/google"),
    ("POST", "/api/v1/auth/google"),
    ("GET", "/api/v1/auth/google/callback"),
    ("POST", "/api/v1/auth/google/callback"),
    ("POST", "/api/v1/auth/refresh"),
    ("POST", "/api/v1/auth/refresh-token"),
    ("GET", "/api/v1/flights"),
    ("GET", "/api/v1/flights/search"),
    ("GET", "/api/v1/airports"),
    ("GET", "/api/v1/airlines"),
    ("GET", "/api/v1/planes"),
    ("POST", "/api/v1/vouchers/validate"),
    ("GET", "/api/v1/tier-rules"),
    ("POST", "/api/v1/payments/mock-checkout"),
    ("GET", "/health"),
    ("GET", "/ready"),
}


def is_public_endpoint(method: str, path: str) -> bool:
    if (method.upper(), path) in PUBLIC_PATHS:
        return True
    # Public flight details / availability
    if method.upper() == "GET" and (path.startswith("/api/v1/flights/") or path.startswith("/api/v1/airports/") or path.startswith("/api/v1/airlines/")):
        return True
    return False


def is_admin_endpoint(method: str, path: str) -> bool:
    m = method.upper()
    # Admin mutations on catalogs
    if m in ["POST", "PATCH", "PUT", "DELETE"]:
        if path.startswith("/api/v1/airports") or path.startswith("/api/v1/airlines") or path.startswith("/api/v1/planes") or path.startswith("/api/v1/flights"):
            # Exclude public search
            if path == "/api/v1/flights/search":
                return False
            return True
        if path.startswith("/api/v1/tier-rules"):
            return True
        if path.startswith("/api/v1/vouchers") and not path.endswith("/validate"):
            return True
        if path.startswith("/api/v1/users/") and ("/role" in path or "/status" in path):
            return True
        if path.startswith("/api/v1/notifications/campaigns"):
            return True
    if m == "DELETE" and path.startswith("/api/v1/users/"):
        return True
    return False


def verify_and_extract_claims(auth_header: Optional[str]) -> Tuple[Optional[dict], Optional[ResponseEnvelope]]:
    """
    Verifies Bearer JWT token and returns (claims, None) on success,
    or (None, ResponseEnvelope) on error.
    """
    if not auth_header or not auth_header.startswith("Bearer "):
        return None, ResponseEnvelope.fail(
            code=ErrorCode.UNAUTHORIZED.value,
            message="Missing or malformed Authorization Bearer header.",
        )

    token = auth_header[7:].strip()
    key = get_jwt_public_key()
    try:
        # Support RS256 with fallback to HS256
        algorithms = ["RS256", "HS256"]
        payload = jwt.decode(
            token,
            key,
            algorithms=algorithms,
            options={"verify_aud": False},
        )
        return payload, None
    except jwt.ExpiredSignatureError:
        return None, ResponseEnvelope.fail(
            code=ErrorCode.TOKEN_EXPIRED.value,
            message="Authentication token has expired.",
        )
    except jwt.InvalidTokenError as e:
        return None, ResponseEnvelope.fail(
            code=ErrorCode.UNAUTHORIZED.value,
            message=f"Invalid authentication token: {str(e)}",
        )

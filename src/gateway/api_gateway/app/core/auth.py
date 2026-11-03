from pathlib import Path
from typing import Optional, Set, Tuple

import jwt

from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions.base import ErrorCode
from src.gateway.api_gateway.app.core.config import settings

# Cached RSA public key
_PUBLIC_KEY: Optional[str] = None

# Valid standardized RBAC roles in AERO_SOA
VALID_ROLES: Set[str] = {"PASSENGER", "GATE_AGENT", "ADMIN"}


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

    return ""


# Public endpoints accessible without authentication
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
    ("GET", "/api/v1/flights/search"),
    ("GET", "/api/v1/airports"),
    ("POST", "/api/v1/vouchers/validate"),
    ("GET", "/api/v1/tier-rules"),
    ("POST", "/api/v1/seats/locks"),
    ("POST", "/api/v1/bookings"),
    ("POST", "/api/v1/payments"),
    ("POST", "/api/v1/payments/mock-checkout"),
    ("GET", "/health"),
    ("GET", "/ready"),
}


def is_public_endpoint(method: str, path: str) -> bool:
    m = method.upper()
    if (m, path) in PUBLIC_PATHS:
        return True

    # Guest/passenger seat lock release
    if m == "DELETE" and path.startswith("/api/v1/seats/locks/"):
        return True

    # Public passenger flight availability, seats, and flight detail (APIs.md Section 4.2)
    if m == "GET" and path.startswith("/api/v1/flights/"):
        if (
            path.endswith("/availability")
            or path.endswith("/seats")
            or (path.count("/") == 4 and not path.endswith("/payment"))
        ):
            return True

    return False


def is_admin_endpoint(method: str, path: str) -> bool:
    m = method.upper()

    # Catalog listing & single-entity administration (APIs.md Section 4.2)
    # GET /flights, /airlines, /planes are ADMIN only (excluding /flights/search)
    if path == "/api/v1/flights" and m == "GET":
        return True
    if (path == "/api/v1/airlines" or path.startswith("/api/v1/airlines/")) and m == "GET":
        return True
    if (path == "/api/v1/planes" or path.startswith("/api/v1/planes/")) and m == "GET":
        return True
    if path.startswith("/api/v1/airports/") and m == "GET":
        return True

    # User management
    if path == "/api/v1/users" or path.startswith("/api/v1/users/"):
        return True

    # Reports & Analytics
    if path.startswith("/api/v1/reports") or path.startswith("/api/v1/analytics"):
        return True

    # Catalog mutations
    if m in ["POST", "PATCH", "PUT", "DELETE"]:
        if (
            path.startswith("/api/v1/airports")
            or path.startswith("/api/v1/airlines")
            or path.startswith("/api/v1/planes")
            or path.startswith("/api/v1/flights")
        ):
            return True
        if path.startswith("/api/v1/tier-rules"):
            return True
        if path.startswith("/api/v1/vouchers") and not path.endswith("/validate"):
            return True
        if path.startswith("/api/v1/notifications/campaigns"):
            return True

    return False


def verify_and_extract_claims(
    auth_header: Optional[str],
) -> Tuple[Optional[dict], Optional[ResponseEnvelope]]:
    """
    Strictly verifies Bearer JWT token using RS256 with Identity Service public key.
    Rejects HS256 tokens and validates standardized roles (PASSENGER, GATE_AGENT, ADMIN).
    Never throws unhandled exceptions out to the reverse proxy.
    """
    if not auth_header or not auth_header.startswith("Bearer "):
        return None, ResponseEnvelope.fail(
            code=ErrorCode.UNAUTHORIZED.value,
            message="Missing or malformed Authorization Bearer header.",
        )

    token = auth_header[7:].strip()
    if not token or token in ("undefined", "null"):
        return None, ResponseEnvelope.fail(
            code=ErrorCode.UNAUTHORIZED.value,
            message="Invalid authentication token provided.",
        )

    key = get_jwt_public_key()
    if not key or "BEGIN PUBLIC KEY" not in key:
        return None, ResponseEnvelope.fail(
            code=ErrorCode.INTERNAL_SERVER_ERROR.value,
            message="Server public key is not configured for RS256 token verification.",
        )

    try:
        payload = jwt.decode(
            token,
            key,
            algorithms=["RS256"],
            options={"verify_aud": False},
        )
    except jwt.ExpiredSignatureError:
        return None, ResponseEnvelope.fail(
            code=ErrorCode.TOKEN_EXPIRED.value,
            message="Authentication token has expired.",
        )
    except jwt.InvalidAlgorithmError:
        return None, ResponseEnvelope.fail(
            code=ErrorCode.UNAUTHORIZED.value,
            message="Invalid token algorithm. Only RS256 tokens are accepted.",
        )
    except jwt.PyJWTError as e:
        return None, ResponseEnvelope.fail(
            code=ErrorCode.UNAUTHORIZED.value,
            message=f"Invalid authentication token: {str(e)}",
        )
    except Exception as exc:
        return None, ResponseEnvelope.fail(
            code=ErrorCode.UNAUTHORIZED.value,
            message=f"Authentication token verification failed: {str(exc)}",
        )

    # Validate standardized RBAC role
    role = payload.get("role")
    if role not in VALID_ROLES:
        return None, ResponseEnvelope.fail(
            code=ErrorCode.FORBIDDEN.value,
            message=f"Invalid or deprecated role '{role}'. Valid roles are: {', '.join(sorted(VALID_ROLES))}",
        )

    return payload, None

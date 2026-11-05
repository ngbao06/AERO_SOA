from typing import Optional, Set, Tuple

import httpx

from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions.base import ErrorCode
from src.gateway.api_gateway.app.core.config import settings

# Valid standardized RBAC roles in AERO_SOA
VALID_ROLES: Set[str] = {"PASSENGER", "GATE_AGENT", "ADMIN"}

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
    ("GET", "/health"),
    ("GET", "/ready"),
}


def is_public_endpoint(method: str, path: str) -> bool:
    m = method.upper()
    if (m, path) in PUBLIC_PATHS:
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

    # User profile / self-management is for the current authenticated user (APIs.md Section 3.2)
    if path == "/api/v1/users/me" or path.startswith("/api/v1/users/me/"):
        return False

    # User administration (APIs.md Section 3.3)
    if path == "/api/v1/users" or path.startswith("/api/v1/users/"):
        return True

    # Loyalty adjustment on another user requires ADMIN (APIs.md Section 7.2)
    if "/api/v1/loyalty/users/" in path and path.endswith("/adjustments"):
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


async def verify_and_extract_claims(
    auth_header: Optional[str],
    req_id: Optional[str] = None,
    client: Optional[httpx.AsyncClient] = None,
) -> Tuple[Optional[dict], Optional[ResponseEnvelope], int]:
    """
    Verifies Bearer JWT token by calling Identity Service REST API:
    GET /api/v1/auth/verify
    Forwards Bearer token and X-Request-Id.
    Identity verifies RS256 signature, expiry, blacklist/revocation, role, and active user status.
    Fail-closed: Returns 503 UPSTREAM_UNAVAILABLE if Identity service is down.
    """
    if not auth_header or not auth_header.startswith("Bearer "):
        envelope = ResponseEnvelope.fail(
            code=ErrorCode.UNAUTHORIZED.value,
            message="Missing or malformed Authorization Bearer header.",
            request_id=req_id,
        )
        return None, envelope, 401

    token = auth_header[7:].strip()
    if not token or token in ("undefined", "null"):
        envelope = ResponseEnvelope.fail(
            code=ErrorCode.UNAUTHORIZED.value,
            message="Invalid authentication token provided.",
            request_id=req_id,
        )
        return None, envelope, 401

    verify_url = f"{settings.IDENTITY_SERVICE_URL}/api/v1/auth/verify"
    headers = {
        "Authorization": auth_header,
        "Accept": "application/json",
    }
    if req_id:
        headers["X-Request-Id"] = req_id

    try:
        should_close = False
        active_client = client
        if active_client is None:
            active_client = httpx.AsyncClient(timeout=10.0)
            should_close = True
        try:
            resp = await active_client.get(verify_url, headers=headers, timeout=10.0)
        finally:
            if should_close:
                await active_client.aclose()

        if resp.status_code == 200:
            data = resp.json()
            claims = data.get("data")
            return claims, None, 200

        try:
            err_json = resp.json()
            err_envelope = ResponseEnvelope.model_validate(err_json)
        except Exception:
            err_envelope = ResponseEnvelope.fail(
                code=ErrorCode.UNAUTHORIZED.value
                if resp.status_code < 500
                else ErrorCode.UPSTREAM_UNAVAILABLE.value,
                message=resp.text or "Authentication verification failed.",
                request_id=req_id,
            )
        return None, err_envelope, resp.status_code

    except (httpx.ConnectError, httpx.TimeoutException, Exception) as exc:
        err_envelope = ResponseEnvelope.fail(
            code=ErrorCode.UPSTREAM_UNAVAILABLE.value,
            message=f"Authentication service temporarily unavailable: {str(exc)}",
            request_id=req_id,
        )
        return None, err_envelope, 503

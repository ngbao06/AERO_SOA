from typing import Dict

import httpx
from fastapi import Request, Response
from fastapi.responses import JSONResponse

from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions.base import ErrorCode
from src.backend.shared.utils.request_id import get_request_id
from src.gateway.api_gateway.app.core.auth import (
    is_admin_endpoint,
    is_public_endpoint,
    verify_and_extract_claims,
)
from src.gateway.api_gateway.app.core.config import settings

# Route prefix to upstream target mapping
ROUTE_MAP: Dict[str, str] = {
    "/api/v1/auth": settings.IDENTITY_SERVICE_URL,
    "/api/v1/users": settings.IDENTITY_SERVICE_URL,
    "/api/v1/notifications": settings.IDENTITY_SERVICE_URL,
    "/api/v1/flights": settings.FLIGHT_SERVICE_URL,
    "/api/v1/airports": settings.FLIGHT_SERVICE_URL,
    "/api/v1/airlines": settings.FLIGHT_SERVICE_URL,
    "/api/v1/planes": settings.FLIGHT_SERVICE_URL,
    "/api/v1/bookings": settings.BOOKING_SERVICE_URL,
    "/api/v1/seats": settings.BOOKING_SERVICE_URL,
    "/api/v1/tickets": settings.BOOKING_SERVICE_URL,
    "/api/v1/payments": settings.PAYMENT_SERVICE_URL,
    "/api/v1/loyalty": settings.LOYALTY_SERVICE_URL,
    "/api/v1/vouchers": settings.LOYALTY_SERVICE_URL,
    "/api/v1/tier-rules": settings.LOYALTY_SERVICE_URL,
    "/api/v1/analytics": settings.ANALYTICS_SERVICE_URL,
    "/api/v1/reports": settings.ANALYTICS_SERVICE_URL,
}


def resolve_upstream_url(path: str) -> str | None:
    # Special route: /api/v1/bookings/{id}/payment belongs to Payment Service (APIs.md Section 6)
    if path.startswith("/api/v1/bookings/") and path.endswith("/payment"):
        return settings.PAYMENT_SERVICE_URL

    # Special route: /api/v1/flights/{id}/seats belongs to Booking Service (APIs.md Section 5.1)
    if path.startswith("/api/v1/flights/") and path.endswith("/seats"):
        return settings.BOOKING_SERVICE_URL

    for prefix, target_base in ROUTE_MAP.items():
        if path == prefix or path.startswith(f"{prefix}/"):
            return target_base
    return None


STRIP_CLIENT_HEADERS = {
    "x-user-id",
    "x-user-role",
    "x-user-roles",
    "x-user-email",
    "x-user-name",
    "x-authenticated-user",
    "host",
    "content-length",
    "connection",
    "keep-alive",
    "proxy-authenticate",
    "proxy-authorization",
    "te",
    "trailers",
    "transfer-encoding",
    "upgrade",
}
UNTRUSTED_CLIENT_HEADERS = STRIP_CLIENT_HEADERS


async def proxy_request(request: Request, client: httpx.AsyncClient) -> Response:
    path = request.url.path
    method = request.method.upper()
    upstream_base = resolve_upstream_url(path)
    req_id = get_request_id()

    if not upstream_base:
        envelope = ResponseEnvelope.fail(
            code=ErrorCode.NOT_FOUND.value,
            message=f"No upstream service configured for path: {path}",
            request_id=req_id,
        )
        return JSONResponse(status_code=404, content=envelope.model_dump(by_alias=True))

    # Strip untrusted identity headers and hop-by-hop transport headers from client
    headers = {
        k: v for k, v in request.headers.items()
        if k.lower() not in STRIP_CLIENT_HEADERS
    }
    headers["x-request-id"] = req_id

    # Check Authentication & RBAC
    auth_header = request.headers.get("Authorization")
    claims = None

    if auth_header and auth_header.startswith("Bearer "):
        claims, err_envelope = verify_and_extract_claims(auth_header)
        if err_envelope and not is_public_endpoint(method, path):
            if err_envelope.meta:
                err_envelope.meta.request_id = req_id
            status_code = (
                401
                if err_envelope.error
                and err_envelope.error.code
                in [ErrorCode.UNAUTHORIZED.value, ErrorCode.TOKEN_EXPIRED.value]
                else 403
            )
            return JSONResponse(status_code=status_code, content=err_envelope.model_dump(by_alias=True))
    elif not is_public_endpoint(method, path):
        envelope = ResponseEnvelope.fail(
            code=ErrorCode.UNAUTHORIZED.value,
            message="Authentication required. Please provide a valid Bearer token.",
            request_id=req_id,
        )
        return JSONResponse(status_code=401, content=envelope.model_dump(by_alias=True))

    # RBAC check
    if is_admin_endpoint(method, path):
        role = claims.get("role") if claims else None
        if role != "ADMIN":
            envelope = ResponseEnvelope.fail(
                code=ErrorCode.FORBIDDEN.value,
                message="Access forbidden. Administrator privileges required.",
                request_id=req_id,
            )
            return JSONResponse(status_code=403, content=envelope.model_dump(by_alias=True))

    # Inject trusted identity claims into upstream headers
    if claims:
        user_id = claims.get("userId") or claims.get("sub") or claims.get("user_id")
        if user_id:
            headers["x-user-id"] = str(user_id)
        if claims.get("role"):
            headers["x-user-role"] = str(claims["role"])
        if claims.get("email"):
            headers["x-user-email"] = str(claims["email"])

    target_url = f"{upstream_base}{path}"
    if request.url.query:
        target_url = f"{target_url}?{request.url.query}"

    try:
        body = await request.body()
        upstream_resp = await client.request(
            method=request.method,
            url=target_url,
            headers=headers,
            content=body,
            timeout=30.0,
        )

        excluded_headers = {
            "content-encoding",
            "content-length",
            "transfer-encoding",
            "connection",
        }
        resp_headers = {
            k: v for k, v in upstream_resp.headers.items() if k.lower() not in excluded_headers
        }
        resp_headers["x-request-id"] = req_id

        return Response(
            content=upstream_resp.content,
            status_code=upstream_resp.status_code,
            headers=resp_headers,
            media_type=upstream_resp.headers.get("content-type"),
        )
    except httpx.ConnectError:
        envelope = ResponseEnvelope.fail(
            code=ErrorCode.SERVICE_UNAVAILABLE.value,
            message=f"Upstream service for {path} is temporarily unreachable.",
            request_id=req_id,
        )
        return JSONResponse(status_code=503, content=envelope.model_dump(by_alias=True))
    except httpx.TimeoutException:
        envelope = ResponseEnvelope.fail(
            code=ErrorCode.SERVICE_UNAVAILABLE.value,
            message=f"Upstream service for {path} timed out after 30 seconds.",
            request_id=req_id,
        )
        return JSONResponse(status_code=504, content=envelope.model_dump(by_alias=True))
    except Exception as exc:
        envelope = ResponseEnvelope.fail(
            code=ErrorCode.INTERNAL_SERVER_ERROR.value,
            message=f"Gateway encountered an unexpected proxy error: {str(exc)}",
            request_id=req_id,
        )
        return JSONResponse(status_code=502, content=envelope.model_dump(by_alias=True))

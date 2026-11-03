from typing import Dict

import httpx
from fastapi import Request, Response
from fastapi.responses import JSONResponse

from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions.base import ErrorCode
from src.backend.shared.utils.request_id import get_request_id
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
    for prefix, target_base in ROUTE_MAP.items():
        if path == prefix or path.startswith(f"{prefix}/"):
            return target_base
    return None


async def proxy_request(request: Request, client: httpx.AsyncClient) -> Response:
    path = request.url.path
    upstream_base = resolve_upstream_url(path)

    if not upstream_base:
        req_id = get_request_id()
        envelope = ResponseEnvelope.fail(
            code=ErrorCode.NOT_FOUND.value,
            message=f"No upstream service configured for path: {path}",
            request_id=req_id,
        )
        return JSONResponse(status_code=404, content=envelope.model_dump(by_alias=True))

    target_url = f"{upstream_base}{path}"
    if request.url.query:
        target_url = f"{target_url}?{request.url.query}"

    req_id = get_request_id()

    # Forward headers
    headers = dict(request.headers)
    headers["x-request-id"] = req_id
    # Remove host so httpx uses upstream host
    headers.pop("host", None)

    try:
        body = await request.body()
        upstream_resp = await client.request(
            method=request.method,
            url=target_url,
            headers=headers,
            content=body,
            timeout=30.0,
        )

        # Build response back to caller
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
            message=f"Upstream service for {path} timed out.",
            request_id=req_id,
        )
        return JSONResponse(status_code=504, content=envelope.model_dump(by_alias=True))
    except Exception as exc:
        envelope = ResponseEnvelope.fail(
            code=ErrorCode.INTERNAL_SERVER_ERROR.value,
            message=f"Gateway proxy error: {str(exc)}",
            request_id=req_id,
        )
        return JSONResponse(status_code=500, content=envelope.model_dump(by_alias=True))

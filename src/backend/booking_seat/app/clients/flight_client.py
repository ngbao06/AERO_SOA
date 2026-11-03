from typing import Any, Dict, Optional

import httpx

from src.backend.booking_seat.app.core.config import settings
from src.backend.shared.exceptions.base import AppException, ErrorCode


class FlightCatalogClient:
    def __init__(self, base_url: Optional[str] = None):
        self.base_url = base_url or getattr(
            settings,
            "FLIGHT_CATALOG_SERVICE_URL",
            getattr(settings, "FLIGHT_SERVICE_URL", "http://127.0.0.1:8081"),
        )

    async def verify_flight(self, flight_id: str) -> Dict[str, Any]:
        url = f"{self.base_url}/internal/flights/{flight_id}/verify"
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(url)
                if resp.status_code == 200:
                    return resp.json().get("data", {})
                if resp.status_code == 404:
                    raise AppException(
                        code=ErrorCode.FLIGHT_NOT_FOUND,
                        message=f"Flight {flight_id} not found in catalog.",
                        status_code=404,
                    )
                raise AppException(
                    code=ErrorCode.SERVICE_UNAVAILABLE,
                    message=f"Flight Catalog Service returned error {resp.status_code}.",
                    status_code=503,
                )
        except AppException:
            raise
        except Exception as exc:
            raise AppException(
                code=ErrorCode.SERVICE_UNAVAILABLE,
                message=f"Failed to communicate with Flight Catalog Service: {str(exc)}",
                status_code=503,
            ) from exc

    async def get_seats_source(self, flight_id: str) -> Dict[str, Any]:
        url = f"{self.base_url}/internal/flights/{flight_id}/seats-source"
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(url)
                if resp.status_code == 200:
                    return resp.json().get("data", {})
                if resp.status_code == 404:
                    raise AppException(
                        code=ErrorCode.FLIGHT_NOT_FOUND,
                        message=f"Flight {flight_id} seats source not found.",
                        status_code=404,
                    )
                raise AppException(
                    code=ErrorCode.SERVICE_UNAVAILABLE,
                    message=f"Flight Catalog Service returned error {resp.status_code}.",
                    status_code=503,
                )
        except AppException:
            raise
        except Exception as exc:
            raise AppException(
                code=ErrorCode.SERVICE_UNAVAILABLE,
                message=f"Failed to communicate with Flight Catalog Service: {str(exc)}",
                status_code=503,
            ) from exc

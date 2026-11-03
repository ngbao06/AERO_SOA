from typing import Any, Dict, Optional

import httpx

from src.backend.payment.app.core.config import settings
from src.backend.shared.exceptions.base import AppException, ErrorCode


class BookingClient:
    def __init__(self, base_url: Optional[str] = None):
        self.base_url = base_url or settings.BOOKING_SERVICE_URL

    async def get_booking(self, booking_id: str) -> Dict[str, Any]:
        url = f"{self.base_url}/api/v1/bookings/{booking_id}"
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(url)
                if resp.status_code == 200:
                    return resp.json().get("data", {})
                if resp.status_code == 404:
                    raise AppException(
                        code=ErrorCode.BOOKING_NOT_FOUND,
                        message=f"Booking {booking_id} not found.",
                        status_code=404,
                    )
                raise AppException(
                    code=ErrorCode.SERVICE_UNAVAILABLE,
                    message=f"Booking Service returned error {resp.status_code}.",
                    status_code=503,
                )
        except AppException:
            raise
        except Exception as exc:
            raise AppException(
                code=ErrorCode.SERVICE_UNAVAILABLE,
                message=f"Failed to communicate with Booking Service: {str(exc)}",
                status_code=503,
            ) from exc

from typing import Any, Dict, Optional

import httpx

from src.backend.payment.app.core.config import settings
from src.backend.shared.exceptions.base import AppException, ErrorCode


class BookingClient:
    def __init__(self, base_url: Optional[str] = None):
        self.base_url = base_url or settings.BOOKING_SERVICE_URL

    async def get_booking(
        self,
        booking_id: int,
        user_id: Optional[str] = None,
        role: Optional[str] = None,
    ) -> Dict[str, Any]:
        url = f"{self.base_url}/internal/bookings/{booking_id}/price"
        headers = {
            "X-Internal-Service": "payment_service",
            "X-Internal-Secret": settings.INTERNAL_SERVICE_SECRET,
        }

        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(url, headers=headers)
                if resp.status_code == 200:
                    return resp.json().get("data", {})
                if resp.status_code == 404:
                    raise AppException(
                        code=ErrorCode.BOOKING_NOT_FOUND,
                        message=f"Booking {booking_id} not found.",
                        status_code=404,
                    )
                if resp.status_code in (401, 403):
                    raise AppException(
                        code=ErrorCode.FORBIDDEN,
                        message="Internal communication with Booking Service failed: invalid credentials.",
                        status_code=403,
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

    async def notify_payment_status(
        self,
        booking_id: int,
        payment_id: int,
        status: str,
    ) -> Dict[str, Any]:
        url = f"{self.base_url}/internal/bookings/{booking_id}/payment-complete"
        headers = {
            "X-Internal-Service": "payment_service",
            "X-Internal-Secret": settings.INTERNAL_SERVICE_SECRET,
        }
        payload = {
            "paymentId": payment_id,
            "status": status,
        }
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.post(url, json=payload, headers=headers)
                if resp.status_code == 200:
                    return resp.json().get("data", {})
        except Exception:
            pass
        return {}

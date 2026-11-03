from typing import Any, Dict, Optional

import httpx

from src.backend.booking_seat.app.core.config import settings
from src.backend.shared.exceptions.base import AppException, ErrorCode


class LoyaltyClient:
    def __init__(self, base_url: Optional[str] = None):
        self.base_url = base_url or settings.LOYALTY_SERVICE_URL

    async def validate_voucher(self, voucher_code: str, order_amount: float) -> Dict[str, Any]:
        url = f"{self.base_url}/api/v1/vouchers/validate"
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.post(
                    url,
                    json={"voucherCode": voucher_code, "orderAmount": order_amount},
                )
                if resp.status_code == 200:
                    data = resp.json().get("data", {})
                    return data
                if resp.status_code == 404:
                    return {"isValid": False, "discountApplied": 0.0, "finalAmount": order_amount, "message": "Voucher not found"}
                raise AppException(
                    code=ErrorCode.SERVICE_UNAVAILABLE,
                    message=f"Loyalty Service returned error {resp.status_code}.",
                    status_code=503,
                )
        except AppException:
            raise
        except Exception as exc:
            raise AppException(
                code=ErrorCode.SERVICE_UNAVAILABLE,
                message=f"Failed to communicate with Loyalty Service: {str(exc)}",
                status_code=503,
            ) from exc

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
                    return {
                        "isValid": False,
                        "discountApplied": 0.0,
                        "finalAmount": order_amount,
                        "message": "Voucher not found",
                    }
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

    async def apply_voucher(
        self,
        voucher_code: str,
        booking_id: str,
        user_id: str,
        amount: float,
    ) -> Dict[str, Any]:
        url = f"{self.base_url}/internal/vouchers/apply"
        headers = {
            "X-Internal-Service": "booking-service",
            "X-Internal-Secret": settings.INTERNAL_SERVICE_SECRET,
        }
        body = {
            "code": voucher_code,
            "voucherCode": voucher_code,
            "bookingId": booking_id,
            "userId": user_id,
            "amount": amount,
        }
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.post(url, json=body, headers=headers)
                if resp.status_code in (200, 201):
                    return resp.json().get("data", {})
                err_data = resp.json().get("error", {})
                raise AppException(
                    code=err_data.get("code") or ErrorCode.VALIDATION_ERROR.value,
                    message=err_data.get("message")
                    or f"Loyalty Service returned error {resp.status_code}.",
                    status_code=resp.status_code,
                )
        except AppException:
            raise
        except Exception as exc:
            raise AppException(
                code=ErrorCode.SERVICE_UNAVAILABLE,
                message=f"Failed to communicate with Loyalty Service: {str(exc)}",
                status_code=503,
            ) from exc

    async def restore_voucher(
        self,
        voucher_id: Optional[str] = None,
        saga_id: Optional[str] = None,
        reason: str = "Saga compensation",
        booking_id: Optional[str] = None,
        voucher_code: Optional[str] = None,
    ) -> Dict[str, Any]:
        url = f"{self.base_url}/internal/vouchers/restore"
        headers = {
            "X-Internal-Service": "booking-service",
            "X-Internal-Secret": settings.INTERNAL_SERVICE_SECRET,
        }
        body: Dict[str, Any] = {
            "reason": reason,
        }
        if voucher_id:
            body["voucherId"] = voucher_id
        if saga_id:
            body["sagaId"] = saga_id
        if booking_id:
            body["bookingId"] = booking_id
        if voucher_code:
            body["voucherCode"] = voucher_code

        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.post(url, json=body, headers=headers)
                if resp.status_code in (200, 204):
                    return resp.json().get("data", {})
                err_data = resp.json().get("error", {})
                raise AppException(
                    code=err_data.get("code") or ErrorCode.INTERNAL_ERROR.value,
                    message=err_data.get("message")
                    or f"Loyalty Service restore failed with status {resp.status_code}.",
                    status_code=resp.status_code,
                )
        except AppException:
            raise
        except Exception as exc:
            raise AppException(
                code=ErrorCode.SERVICE_UNAVAILABLE,
                message=f"Failed to communicate with Loyalty Service for restore: {str(exc)}",
                status_code=503,
            ) from exc

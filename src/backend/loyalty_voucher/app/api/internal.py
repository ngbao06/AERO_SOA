from fastapi import APIRouter

from src.backend.loyalty_voucher.app.schemas.voucher import (
    ApplyVoucherInternalRequest,
    RestoreVoucherInternalRequest,
)
from src.backend.shared.envelopes.response import ResponseEnvelope

router = APIRouter(prefix="/internal/vouchers", tags=["Internal Vouchers"])


@router.post("/apply", response_model=ResponseEnvelope[dict])
async def apply_voucher_internal(req: ApplyVoucherInternalRequest):
    return ResponseEnvelope.ok(
        data={
            "voucherCode": req.voucher_code,
            "bookingId": req.booking_id,
            "discountAmount": 100000,
            "status": "HELD",
        }
    )


@router.post("/restore", response_model=ResponseEnvelope[dict])
async def restore_voucher_internal(req: RestoreVoucherInternalRequest):
    return ResponseEnvelope.ok(
        data={
            "voucherCode": req.voucher_code,
            "bookingId": req.booking_id,
            "status": "RESTORED",
        }
    )

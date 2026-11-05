from typing import Optional

from fastapi import APIRouter, Depends, Header
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.loyalty_voucher.app.core.config import settings
from src.backend.loyalty_voucher.app.core.database import get_db_session
from src.backend.loyalty_voucher.app.schemas.voucher import (
    InternalApplyVoucherRequest,
    InternalRestoreVoucherRequest,
)
from src.backend.loyalty_voucher.app.services.voucher_service import VoucherService
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions.base import AppException, ErrorCode

router = APIRouter(prefix="/internal/vouchers", tags=["Internal Vouchers"])


def verify_internal_secret(
    x_internal_service: Optional[str] = Header(None, alias="X-Internal-Service"),
    x_internal_secret: Optional[str] = Header(None, alias="X-Internal-Secret"),
) -> None:
    if (
        not x_internal_service
        or not x_internal_secret
        or x_internal_secret != settings.INTERNAL_SERVICE_SECRET
    ):
        raise AppException(
            code=ErrorCode.FORBIDDEN,
            message="Forbidden: Missing or invalid internal service credentials.",
            status_code=403,
        )


@router.post("/apply", response_model=ResponseEnvelope[dict])
async def apply_voucher_internal(
    req: InternalApplyVoucherRequest,
    _auth: None = Depends(verify_internal_secret),
    db: AsyncSession = Depends(get_db_session),
):
    service = VoucherService(db)
    data = await service.apply_voucher(
        req.voucher_code,
        booking_id=req.booking_id,
        user_id=req.user_id,
        amount=req.amount,
    )
    return ResponseEnvelope.success_response(data=data.model_dump(by_alias=True))


@router.post("/restore", response_model=ResponseEnvelope[dict])
async def restore_voucher_internal(
    req: InternalRestoreVoucherRequest,
    _auth: None = Depends(verify_internal_secret),
    db: AsyncSession = Depends(get_db_session),
):
    service = VoucherService(db)
    v = await service.restore_voucher(
        voucher_id=req.voucher_id,
        booking_id_str=req.booking_id,
        saga_id=req.saga_id,
        reason=req.reason,
    )
    return ResponseEnvelope.success_response(
        message="Voucher restored successfully",
        data={
            "voucherId": str(v.id),
            "status": v.status,
            "message": f"Voucher {v.code} restored.",
        },
    )

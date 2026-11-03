from fastapi import APIRouter, Depends
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.loyalty_voucher.app.core.database import get_db_session
from src.backend.loyalty_voucher.app.schemas.voucher import ApplyVoucherRequest
from src.backend.loyalty_voucher.app.services.voucher_service import VoucherService
from src.backend.shared.envelopes.response import ResponseEnvelope

router = APIRouter(prefix="/internal/vouchers", tags=["Internal Vouchers"])


class InternalRestoreRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    voucher_code: str = Field(..., alias="voucherCode")
    booking_id: str = Field(..., alias="bookingId")


@router.post("/apply", response_model=ResponseEnvelope[dict])
async def apply_voucher_internal(
    req: ApplyVoucherRequest,
    db: AsyncSession = Depends(get_db_session),
):
    service = VoucherService(db)
    data = await service.apply_voucher(req)
    return ResponseEnvelope.success_response(data=data.model_dump())


@router.post("/restore", response_model=ResponseEnvelope[dict])
async def restore_voucher_internal(
    req: InternalRestoreRequest,
    db: AsyncSession = Depends(get_db_session),
):
    service = VoucherService(db)
    await service.restore_voucher(req.booking_id)
    return ResponseEnvelope.success_response(data={"message": f"Voucher {req.voucher_code} restored."})

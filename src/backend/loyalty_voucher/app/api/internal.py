from fastapi import APIRouter

from src.backend.loyalty_voucher.app.schemas.voucher import (
    ApplyVoucherInternalRequest,
    RestoreVoucherInternalRequest,
)
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions import NotImplementedException

router = APIRouter(prefix="/internal/vouchers", tags=["Internal Vouchers"])


@router.post("/apply", response_model=ResponseEnvelope[dict])
async def apply_voucher_internal(req: ApplyVoucherInternalRequest):
    raise NotImplementedException("Atomic internal voucher application is not implemented yet in Sprint 2.")


@router.post("/restore", response_model=ResponseEnvelope[dict])
async def restore_voucher_internal(req: RestoreVoucherInternalRequest):
    raise NotImplementedException("Atomic internal voucher restoration is not implemented yet in Sprint 2.")

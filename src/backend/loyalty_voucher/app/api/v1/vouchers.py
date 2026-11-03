from typing import List

from fastapi import APIRouter, Query, status

from src.backend.loyalty_voucher.app.schemas.voucher import (
    ValidateVoucherRequest,
    ValidateVoucherResponseData,
    VoucherCreateRequest,
    VoucherResponseData,
)
from src.backend.shared.envelopes.response import PaginationMeta, ResponseEnvelope

router = APIRouter(prefix="/vouchers", tags=["Vouchers"])


@router.get("", response_model=ResponseEnvelope[List[VoucherResponseData]])
async def list_vouchers(page: int = Query(1, ge=1), limit: int = Query(20, ge=1, le=100)):
    items = [
        VoucherResponseData(
            voucherId="vouch_001",
            code="WELCOME100",
            discountAmount=100000,
            discountPercent=None,
            minSpend=1000000,
            usageCount=45,
            maxUsage=1000,
            validFrom="2026-10-01T00:00:00Z",
            validTo="2026-12-31T23:59:59Z",
            status="ACTIVE",
        )
    ]
    meta = PaginationMeta(page=page, limit=limit, total=len(items), totalPages=1)
    return ResponseEnvelope.ok(data=items, pagination=meta)


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[VoucherResponseData],
)
async def create_voucher(req: VoucherCreateRequest):
    data = VoucherResponseData(
        voucherId="vouch_new_123",
        code=req.code,
        discountAmount=req.discount_amount,
        discountPercent=req.discount_percent,
        minSpend=req.min_spend,
        usageCount=0,
        maxUsage=req.max_usage,
        validFrom=req.valid_from,
        validTo=req.valid_to,
        status="ACTIVE",
    )
    return ResponseEnvelope.ok(data=data)


@router.post("/validate", response_model=ResponseEnvelope[ValidateVoucherResponseData])
async def validate_voucher(req: ValidateVoucherRequest):
    discount = 100000.0 if req.order_amount >= 1000000 else 0.0
    is_valid = discount > 0
    data = ValidateVoucherResponseData(
        isValid=is_valid,
        discountApplied=discount,
        finalAmount=max(0.0, req.order_amount - discount),
        message="Voucher applied successfully" if is_valid else "Minimum spend not met",
    )
    return ResponseEnvelope.ok(data=data)


@router.get("/{voucher_id}", response_model=ResponseEnvelope[VoucherResponseData])
async def get_voucher(voucher_id: str):
    data = VoucherResponseData(
        voucherId=voucher_id,
        code="WELCOME100",
        discountAmount=100000,
        discountPercent=None,
        minSpend=1000000,
        usageCount=45,
        maxUsage=1000,
        validFrom="2026-10-01T00:00:00Z",
        validTo="2026-12-31T23:59:59Z",
        status="ACTIVE",
    )
    return ResponseEnvelope.ok(data=data)


@router.delete("/{voucher_id}", response_model=ResponseEnvelope[dict])
async def delete_voucher(voucher_id: str):
    return ResponseEnvelope.ok(
        data={"message": f"Voucher {voucher_id} disabled/deleted successfully"}
    )

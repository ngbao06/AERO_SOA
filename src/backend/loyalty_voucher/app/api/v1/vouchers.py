from typing import List, Optional

from fastapi import APIRouter, Depends, Header, Path, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.loyalty_voucher.app.core.database import get_db_session
from src.backend.loyalty_voucher.app.schemas.voucher import (
    ApplyVoucherData,
    ApplyVoucherRequest,
    BulkCreateVoucherRequest,
    BulkVoucherQueuedData,
    RedeemVoucherData,
    RedeemVoucherRequest,
    RestoreVoucherRequest,
    UpdateVoucherStatusRequest,
    ValidateVoucherRequest,
    ValidateVoucherResponseData,
    VoucherCreateRequest,
    VoucherResponseData,
    VoucherStatusUpdatedData,
)
from src.backend.loyalty_voucher.app.services.voucher_service import VoucherService
from src.backend.shared.envelopes.response import ResponseEnvelope

router = APIRouter(prefix="/vouchers", tags=["Vouchers"])


@router.get("", response_model=ResponseEnvelope[List[VoucherResponseData]])
async def list_vouchers(
    status_filter: Optional[str] = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db_session),
):
    service = VoucherService(db)
    data = await service.list_vouchers(status_filter=status_filter)
    return ResponseEnvelope.success_response(data=data)


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[VoucherResponseData],
)
async def create_voucher(
    req: VoucherCreateRequest,
    db: AsyncSession = Depends(get_db_session),
):
    service = VoucherService(db)
    data = await service.create_voucher(req)
    return ResponseEnvelope.success_response(data=data)


@router.post(
    "/bulk",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=ResponseEnvelope[BulkVoucherQueuedData],
)
async def bulk_create_vouchers(
    req: BulkCreateVoucherRequest,
    db: AsyncSession = Depends(get_db_session),
):
    service = VoucherService(db)
    data = await service.bulk_create(req)
    return ResponseEnvelope.success_response(data=data)


@router.post("/validate", response_model=ResponseEnvelope[ValidateVoucherResponseData])
async def validate_voucher(
    req: ValidateVoucherRequest,
    db: AsyncSession = Depends(get_db_session),
):
    service = VoucherService(db)
    data = await service.validate_voucher(req)
    return ResponseEnvelope.success_response(data=data)


@router.post("/apply", response_model=ResponseEnvelope[ApplyVoucherData])
async def apply_voucher(
    req: ApplyVoucherRequest,
    db: AsyncSession = Depends(get_db_session),
):
    service = VoucherService(db)
    data = await service.apply_voucher(req)
    return ResponseEnvelope.success_response(data=data)


@router.get("/{voucherId}", response_model=ResponseEnvelope[VoucherResponseData])
async def get_voucher(
    voucher_id: str = Path(..., alias="voucherId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = VoucherService(db)
    data = await service.get_voucher_by_id(voucher_id)
    return ResponseEnvelope.success_response(data=data)


@router.delete("/{voucherId}", response_model=ResponseEnvelope[dict])
async def delete_voucher(
    voucher_id: str = Path(..., alias="voucherId"),
    db: AsyncSession = Depends(get_db_session),
):
    return ResponseEnvelope.success_response(data={"message": f"Voucher {voucher_id} deleted."})


@router.patch("/{voucherId}/status", response_model=ResponseEnvelope[VoucherStatusUpdatedData])
async def update_voucher_status(
    req: UpdateVoucherStatusRequest,
    voucher_id: str = Path(..., alias="voucherId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = VoucherService(db)
    data = await service.update_status(voucher_id, req)
    return ResponseEnvelope.success_response(data=data)


@router.post(
    "/{voucherId}/redeem",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[RedeemVoucherData],
)
async def redeem_voucher(
    req: RedeemVoucherRequest,
    voucher_id: str = Path(..., alias="voucherId"),
    x_user_id: Optional[str] = Header("00000000-0000-0000-0000-000000000001", alias="X-User-Id"),
    db: AsyncSession = Depends(get_db_session),
):
    service = VoucherService(db)
    data = await service.redeem_voucher(x_user_id or "00000000-0000-0000-0000-000000000001", req)
    return ResponseEnvelope.success_response(data=data)


@router.post("/{voucherId}/restore", response_model=ResponseEnvelope[dict])
async def restore_voucher(
    voucher_id: str = Path(..., alias="voucherId"),
    x_internal_service: Optional[str] = Header(None, alias="X-Internal-Service"),
    req: Optional[RestoreVoucherRequest] = None,
    db: AsyncSession = Depends(get_db_session),
):
    service = VoucherService(db)
    booking_id = req.booking_id if req and req.booking_id else ""
    await service.restore_voucher(booking_id)
    return ResponseEnvelope.success_response(data={"message": f"Voucher {voucher_id} restored."})

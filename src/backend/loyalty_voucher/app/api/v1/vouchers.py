from typing import List, Optional

from fastapi import APIRouter, Depends, Header, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.loyalty_voucher.app.core.config import settings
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
from src.backend.shared.envelopes.response import PaginationMeta, ResponseEnvelope
from src.backend.shared.exceptions.base import AppException, ErrorCode
from src.backend.shared.public_id import VoucherId, public_id_path

router = APIRouter(prefix="/vouchers", tags=["Vouchers"])


@router.get("", response_model=ResponseEnvelope[List[VoucherResponseData]])
async def list_vouchers(
    status_filter: Optional[str] = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    page_size: Optional[int] = Query(None, alias="pageSize", ge=1, le=100),
    db: AsyncSession = Depends(get_db_session),
):
    eff_limit = page_size if page_size is not None else limit
    service = VoucherService(db)
    data = await service.list_vouchers(status_filter=status_filter)
    total = len(data)
    start_idx = (page - 1) * eff_limit
    end_idx = start_idx + eff_limit
    paged_items = data[start_idx:end_idx]
    pagination = PaginationMeta(page=page, limit=eff_limit, total=total)
    return ResponseEnvelope.success_response(data=paged_items, pagination=pagination)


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
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    db: AsyncSession = Depends(get_db_session),
):
    service = VoucherService(db)
    data = await service.apply_voucher(
        req.code,
        booking_id=req.booking_id,
        user_id=x_user_id,
    )
    return ResponseEnvelope.success_response(data=data)


@router.get("/{voucherId}", response_model=ResponseEnvelope[VoucherResponseData])
async def get_voucher(
    voucher_id: VoucherId = public_id_path("VCH", "voucherId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = VoucherService(db)
    data = await service.get_voucher_by_id(voucher_id)
    return ResponseEnvelope.success_response(data=data)


@router.delete("/{voucherId}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_voucher(
    voucher_id: VoucherId = public_id_path("VCH", "voucherId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = VoucherService(db)
    await service.delete_voucher(voucher_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch("/{voucherId}/status", response_model=ResponseEnvelope[VoucherStatusUpdatedData])
async def update_voucher_status(
    req: UpdateVoucherStatusRequest,
    voucher_id: VoucherId = public_id_path("VCH", "voucherId"),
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
    voucher_id: VoucherId = public_id_path("VCH", "voucherId"),
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    db: AsyncSession = Depends(get_db_session),
):
    if not x_user_id or x_user_id in ("undefined", "null"):
        raise AppException(
            code=ErrorCode.UNAUTHORIZED,
            message="Authentication required.",
            status_code=401,
        )
    service = VoucherService(db)
    data = await service.redeem_voucher(x_user_id, req)
    return ResponseEnvelope.success_response(data=data)


@router.post("/{voucherId}/restore", response_model=ResponseEnvelope[Optional[dict]])
async def restore_voucher(
    voucher_id: VoucherId = public_id_path("VCH", "voucherId"),
    x_internal_service: Optional[str] = Header(None, alias="X-Internal-Service"),
    x_internal_secret: Optional[str] = Header(None, alias="X-Internal-Secret"),
    req: Optional[RestoreVoucherRequest] = None,
    db: AsyncSession = Depends(get_db_session),
):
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
    service = VoucherService(db)
    b_id = req.booking_id if req and req.booking_id else None
    await service.restore_voucher(
        voucher_id=voucher_id,
        booking_id_str=b_id,
    )
    return ResponseEnvelope.success_response(
        message="Voucher restored successfully",
        data=None,
    )

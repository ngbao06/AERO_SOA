from typing import List, Optional

from fastapi import APIRouter, Header, Path, Query, status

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
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions import NotImplementedException

router = APIRouter(prefix="/vouchers", tags=["Vouchers"])


@router.get("", response_model=ResponseEnvelope[List[VoucherResponseData]])
async def list_vouchers(
    status_filter: Optional[str] = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
):
    raise NotImplementedException("Database-backed voucher listing is not implemented yet in Sprint 2.")


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[VoucherResponseData],
)
async def create_voucher(req: VoucherCreateRequest):
    raise NotImplementedException("Creating voucher is not implemented yet in Sprint 2.")


@router.post(
    "/bulk",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=ResponseEnvelope[BulkVoucherQueuedData],
)
async def bulk_create_vouchers(req: BulkCreateVoucherRequest):
    raise NotImplementedException("Bulk creating vouchers is not implemented yet in Sprint 2.")


@router.post("/validate", response_model=ResponseEnvelope[ValidateVoucherResponseData])
async def validate_voucher(req: ValidateVoucherRequest):
    raise NotImplementedException("Voucher validation rules and persistence are not implemented yet in Sprint 2.")


@router.post("/apply", response_model=ResponseEnvelope[ApplyVoucherData])
async def apply_voucher(req: ApplyVoucherRequest):
    raise NotImplementedException("Applying voucher is not implemented yet in Sprint 2.")


@router.get("/{voucherId}", response_model=ResponseEnvelope[VoucherResponseData])
async def get_voucher(voucher_id: str = Path(..., alias="voucherId")):
    raise NotImplementedException("Database-backed voucher lookup is not implemented yet in Sprint 2.")


@router.delete("/{voucherId}", response_model=ResponseEnvelope[dict])
async def delete_voucher(voucher_id: str = Path(..., alias="voucherId")):
    raise NotImplementedException("Deleting voucher is not implemented yet in Sprint 2.")


@router.patch("/{voucherId}/status", response_model=ResponseEnvelope[VoucherStatusUpdatedData])
async def update_voucher_status(
    voucher_id: str = Path(..., alias="voucherId"),
    req: UpdateVoucherStatusRequest = None,
):
    raise NotImplementedException("Updating voucher status is not implemented yet in Sprint 2.")


@router.post(
    "/{voucherId}/redeem",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[RedeemVoucherData],
)
async def redeem_voucher(
    voucher_id: str = Path(..., alias="voucherId"),
    req: RedeemVoucherRequest = None,
):
    raise NotImplementedException("Redeeming voucher is not implemented yet in Sprint 2.")


@router.post("/{voucherId}/restore", response_model=ResponseEnvelope[dict])
async def restore_voucher(
    voucher_id: str = Path(..., alias="voucherId"),
    x_internal_service: str = Header(..., alias="X-Internal-Service"),
    req: Optional[RestoreVoucherRequest] = None,
):
    raise NotImplementedException("Restoring voucher is not implemented yet in Sprint 2.")

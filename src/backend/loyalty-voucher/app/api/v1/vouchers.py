from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List, Optional
from uuid import UUID

from app.core.database import get_db_session
from app.core.dependencies import get_current_user, require_auth, require_admin, get_request_id, AuthUser, require_internal
from app.models.postgres_models import VoucherStatusEnum
from app.repositories.postgres.voucher_repository import VoucherRepository
from app.services.voucher_service import VoucherService
from app.controllers.voucher_controller import VoucherController
from app.schemas.voucher import (
    VoucherCreate,
    VoucherBulkCreate,
    VoucherBulkResponse,
    VoucherStatusUpdate,
    AssignVoucherRequest,
    VoucherResponse,
    VoucherMemberResponse,
    ValidateVoucherRequest,
    VoucherValidationData,
    RedeemVoucherRequest,
    RedeemVoucherResponse,
    VoucherCreateResponse,
    VoucherStatusUpdateResponse,
    ApplyVoucherRequest,
    ApplyVoucherResponse,
    RestoreVoucherRequest
)
from app.schemas.envelope import APIResponse, PaginatedData
from fastapi import Response

router = APIRouter(prefix="/api/v1/vouchers", tags=["Vouchers"])

def get_voucher_controller(session: AsyncSession = Depends(get_db_session)) -> VoucherController:
    repository = VoucherRepository(session)
    service = VoucherService(repository)
    return VoucherController(service)

@router.post("/validate", response_model=APIResponse[VoucherValidationData])
async def validate_voucher(
    dto: ValidateVoucherRequest,
    user: AuthUser = Depends(require_auth),
    controller: VoucherController = Depends(get_voucher_controller),
    request_id: str = Depends(get_request_id)
):
    return await controller.validate_voucher(dto, user.user_id, request_id)

@router.post("/apply", response_model=APIResponse[ApplyVoucherResponse])
async def apply_voucher(
    dto: ApplyVoucherRequest,
    internal_guard: bool = Depends(require_internal),
    controller: VoucherController = Depends(get_voucher_controller),
    request_id: str = Depends(get_request_id)
):
    # Voucher state transitions are restricted strictly to internal Saga / service calls.
    return await controller.apply_voucher(dto, dto.user_id, request_id)

@router.get("", response_model=APIResponse[PaginatedData[VoucherResponse]])
async def get_available_vouchers(
    page: int = Query(1, ge=1, description="Page number"),
    pageSize: int = Query(20, ge=1, le=100, description="Items per page"),
    includeExpired: bool = Query(False, description="Include expired catalog vouchers"),
    user: AuthUser = Depends(require_auth),
    controller: VoucherController = Depends(get_voucher_controller),
    request_id: str = Depends(get_request_id)
):
    return await controller.get_available_vouchers(
        page, pageSize, request_id, include_expired=includeExpired or user.is_admin()
    )

@router.get("/me", response_model=APIResponse[PaginatedData[VoucherMemberResponse]])
async def get_my_vouchers(
    page: int = Query(1, ge=1, description="Page number"),
    pageSize: int = Query(20, ge=1, le=100, description="Items per page"),
    statusFilter: Optional[VoucherStatusEnum] = Query(None, alias="status", description="Filter by member voucher status"),
    user: AuthUser = Depends(require_auth),
    session: AsyncSession = Depends(get_db_session),
    controller: VoucherController = Depends(get_voucher_controller),
    request_id: str = Depends(get_request_id),
):
    from app.api.v1.loyalty import get_loyalty_controller

    # Ensure new member is initialized & granted their 1-time WELCOME10 voucher
    loyalty_controller = get_loyalty_controller(session)
    await loyalty_controller.service.get_or_create_member(user.user_id)
    return await controller.get_my_vouchers(
        user.user_id, page, pageSize, request_id, status_filter=statusFilter
    )

@router.get("/{voucher_id}", response_model=APIResponse[VoucherResponse])
async def get_voucher_detail(
    voucher_id: UUID,
    user: AuthUser = Depends(require_auth),
    controller: VoucherController = Depends(get_voucher_controller),
    request_id: str = Depends(get_request_id)
):
    return await controller.get_voucher_detail(
        voucher_id, request_id, user_id=user.user_id, is_admin=user.is_admin()
    )

@router.post("", response_model=APIResponse[VoucherCreateResponse], status_code=status.HTTP_201_CREATED)
async def create_voucher(
    dto: VoucherCreate,
    admin: AuthUser = Depends(require_admin),
    controller: VoucherController = Depends(get_voucher_controller),
    request_id: str = Depends(get_request_id)
):
    return await controller.create_voucher(dto, request_id)

@router.post("/bulk", response_model=APIResponse[VoucherBulkResponse], status_code=status.HTTP_202_ACCEPTED)
async def bulk_create_vouchers(
    dto: VoucherBulkCreate,
    admin: AuthUser = Depends(require_admin),
    controller: VoucherController = Depends(get_voucher_controller),
    request_id: str = Depends(get_request_id)
):
    return await controller.bulk_create_vouchers(dto, request_id)

@router.patch("/{voucher_id}/status", response_model=APIResponse[VoucherStatusUpdateResponse])
async def update_voucher_status(
    voucher_id: UUID,
    dto: VoucherStatusUpdate,
    admin: AuthUser = Depends(require_admin),
    controller: VoucherController = Depends(get_voucher_controller),
    request_id: str = Depends(get_request_id)
):
    return await controller.update_voucher_status(voucher_id, dto, request_id)

@router.delete("/{voucher_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_voucher(
    voucher_id: UUID,
    admin: AuthUser = Depends(require_admin),
    controller: VoucherController = Depends(get_voucher_controller),
    request_id: str = Depends(get_request_id)
):
    await controller.delete_voucher(voucher_id, request_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)

@router.post("/{voucher_id}/assign", response_model=APIResponse[VoucherMemberResponse], status_code=status.HTTP_201_CREATED)
async def assign_voucher(
    voucher_id: UUID,
    dto: AssignVoucherRequest,
    admin: AuthUser = Depends(require_admin),
    controller: VoucherController = Depends(get_voucher_controller),
    request_id: str = Depends(get_request_id)
):
    return await controller.assign_voucher(voucher_id, dto, request_id)

@router.post("/{voucher_id}/restore", response_model=APIResponse[None])
async def restore_voucher(
    voucher_id: UUID,
    dto: Optional[RestoreVoucherRequest] = None,
    internal_guard: bool = Depends(require_internal),
    controller: VoucherController = Depends(get_voucher_controller),
    request_id: str = Depends(get_request_id)
):
    return await controller.restore_voucher(voucher_id, dto, request_id)

@router.post("/{voucher_id}/redeem", response_model=APIResponse[RedeemVoucherResponse], status_code=status.HTTP_201_CREATED)
async def redeem_voucher(
    voucher_id: UUID,
    dto: Optional[RedeemVoucherRequest] = None,
    user: AuthUser = Depends(require_auth),
    session: AsyncSession = Depends(get_db_session),
    request_id: str = Depends(get_request_id)
):
    # This remains slightly special since it cross-cuts with LoyaltyService
    from app.api.v1.loyalty import get_loyalty_controller
    loyalty_controller = get_loyalty_controller(session)
    points_cost = dto.points if dto else None
    return await loyalty_controller.redeem_voucher(voucher_id, points_cost, user.user_id, request_id)

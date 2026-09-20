from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List
from uuid import UUID
import math

from app.core.database import get_db_session
from app.core.dependencies import get_current_user, require_admin, get_request_id, AuthUser
from app.repositories.postgres.voucher_repository import VoucherRepository
from app.services.voucher_service import VoucherService
from app.schemas.voucher import (
    VoucherCreate,
    VoucherBulkCreate,
    VoucherStatusUpdate,
    VoucherResponse,
    ValidateVoucherRequest,
    VoucherValidationData
)
from app.schemas.envelope import APIResponse, PaginatedData, PaginationMeta

router = APIRouter(prefix="/api/v1/vouchers", tags=["Vouchers"])

def get_voucher_service(session: AsyncSession = Depends(get_db_session)) -> VoucherService:
    repository = VoucherRepository(session)
    return VoucherService(repository)

@router.post("/validate", response_model=APIResponse[VoucherValidationData])
async def validate_voucher(
    dto: ValidateVoucherRequest,
    user: AuthUser = Depends(get_current_user),
    service: VoucherService = Depends(get_voucher_service),
    request_id: str = Depends(get_request_id)
):
    data = await service.validate_voucher(dto, user.user_id)
    return APIResponse.ok(
        data=data,
        message="Voucher is valid",
        request_id=request_id
    )

@router.get("", response_model=APIResponse[PaginatedData[VoucherResponse]])
async def get_available_vouchers(
    page: int = Query(1, ge=1, description="Page number"),
    limit: int = Query(20, ge=1, le=100, description="Items per page"),
    user: AuthUser = Depends(get_current_user),
    service: VoucherService = Depends(get_voucher_service),
    request_id: str = Depends(get_request_id)
):
    vouchers, total = await service.get_vouchers_for_user(user.user_id, page, limit)
    total_pages = math.ceil(total / limit) if total > 0 else 0
    items = [VoucherResponse.model_validate(v) for v in vouchers]

    paginated_data = PaginatedData[VoucherResponse](
        items=items,
        pagination=PaginationMeta(
            page=page,
            limit=limit,
            total=total,
            totalPages=total_pages
        )
    )
    return APIResponse.ok(
        data=paginated_data,
        message="Vouchers retrieved successfully",
        request_id=request_id
    )

@router.get("/{voucher_id}", response_model=APIResponse[VoucherResponse])
async def get_voucher_detail(
    voucher_id: UUID,
    user: AuthUser = Depends(get_current_user),
    service: VoucherService = Depends(get_voucher_service),
    request_id: str = Depends(get_request_id)
):
    voucher = await service.get_voucher_by_id(
        voucher_id=voucher_id,
        current_user_id=user.user_id,
        is_admin=user.is_admin()
    )
    data = VoucherResponse.model_validate(voucher)
    return APIResponse.ok(
        data=data,
        message="Voucher details retrieved successfully",
        request_id=request_id
    )

@router.post("", response_model=APIResponse[VoucherResponse], status_code=status.HTTP_201_CREATED)
async def create_voucher(
    dto: VoucherCreate,
    admin: AuthUser = Depends(require_admin),
    service: VoucherService = Depends(get_voucher_service),
    request_id: str = Depends(get_request_id)
):
    voucher = await service.create_voucher(dto)
    data = VoucherResponse.model_validate(voucher)
    return APIResponse.ok(
        data=data,
        message="Voucher created successfully",
        request_id=request_id
    )

@router.post("/bulk", response_model=APIResponse[List[VoucherResponse]], status_code=status.HTTP_201_CREATED)
async def bulk_create_vouchers(
    dto: VoucherBulkCreate,
    admin: AuthUser = Depends(require_admin),
    service: VoucherService = Depends(get_voucher_service),
    request_id: str = Depends(get_request_id)
):
    vouchers = await service.bulk_create_vouchers(dto)
    data = [VoucherResponse.model_validate(v) for v in vouchers]
    return APIResponse.ok(
        data=data,
        message=f"{len(data)} vouchers created successfully",
        request_id=request_id
    )

@router.patch("/{voucher_id}/status", response_model=APIResponse[VoucherResponse])
async def update_voucher_status(
    voucher_id: UUID,
    dto: VoucherStatusUpdate,
    admin: AuthUser = Depends(require_admin),
    service: VoucherService = Depends(get_voucher_service),
    request_id: str = Depends(get_request_id)
):
    voucher = await service.update_status(voucher_id, dto)
    data = VoucherResponse.model_validate(voucher)
    return APIResponse.ok(
        data=data,
        message="Voucher status updated successfully",
        request_id=request_id
    )

@router.delete("/{voucher_id}", response_model=APIResponse[None])
async def delete_voucher(
    voucher_id: UUID,
    admin: AuthUser = Depends(require_admin),
    service: VoucherService = Depends(get_voucher_service),
    request_id: str = Depends(get_request_id)
):
    await service.delete_voucher(voucher_id)
    return APIResponse.ok(
        data=None,
        message="Voucher deleted successfully",
        request_id=request_id
    )

@router.post("/{voucher_id}/redeem", response_model=APIResponse[VoucherResponse])
async def redeem_voucher(
    voucher_id: UUID,
    points_cost: int = Query(100, ge=1, description="Points required to redeem"),
    user: AuthUser = Depends(get_current_user),
    session: AsyncSession = Depends(get_db_session),
    request_id: str = Depends(get_request_id)
):
    from app.api.v1.loyalty import get_loyalty_service
    loyalty_service = get_loyalty_service(session)
    voucher = await loyalty_service.redeem_voucher(
        user_id=user.user_id,
        voucher_id=voucher_id,
        points_cost=points_cost
    )
    data = VoucherResponse.model_validate(voucher)
    return APIResponse.ok(
        data=data,
        message="Voucher redeemed successfully",
        request_id=request_id
    )

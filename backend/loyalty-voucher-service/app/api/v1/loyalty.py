from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List
from uuid import UUID
import math

from app.core.database import get_db_session
from app.core.dependencies import require_auth, require_admin, get_request_id, AuthUser
from app.repositories.postgres.loyalty_member_repository import LoyaltyMemberRepository
from app.repositories.postgres.tier_rule_repository import TierRuleRepository
from app.repositories.postgres.voucher_repository import VoucherRepository
from app.repositories.mongo.loyalty_history_repository import LoyaltyHistoryRepository
from app.services.loyalty_service import LoyaltyService
from app.schemas.loyalty import (
    LoyaltyMemberResponse,
    LoyaltyAdjustmentRequest,
    LoyaltyHistoryItem
)
from app.schemas.envelope import APIResponse, PaginatedData, PaginationMeta

router = APIRouter(prefix="/api/v1/loyalty", tags=["Loyalty"])

def get_loyalty_service(session: AsyncSession = Depends(get_db_session)) -> LoyaltyService:
    return LoyaltyService(
        member_repo=LoyaltyMemberRepository(session),
        tier_rule_repo=TierRuleRepository(session),
        voucher_repo=VoucherRepository(session),
        history_repo=LoyaltyHistoryRepository()
    )

@router.get("/me", response_model=APIResponse[LoyaltyMemberResponse])
async def get_my_loyalty(
    user: AuthUser = Depends(require_auth),
    service: LoyaltyService = Depends(get_loyalty_service),
    request_id: str = Depends(get_request_id)
):
    member = await service.get_or_create_member(user.user_id)
    data = LoyaltyMemberResponse.model_validate(member)
    return APIResponse.ok(
        data=data,
        message="Loyalty member retrieved successfully",
        request_id=request_id
    )

@router.get("/me/history", response_model=APIResponse[PaginatedData[LoyaltyHistoryItem]])
async def get_my_loyalty_history(
    page: int = Query(1, ge=1, description="Page number"),
    limit: int = Query(20, ge=1, le=100, description="Items per page"),
    user: AuthUser = Depends(require_auth),
    service: LoyaltyService = Depends(get_loyalty_service),
    request_id: str = Depends(get_request_id)
):
    items_raw, total = await service.get_history(user.user_id, page, limit)
    total_pages = math.ceil(total / limit) if total > 0 else 0
    items = [LoyaltyHistoryItem.model_validate(item) for item in items_raw]

    paginated = PaginatedData[LoyaltyHistoryItem](
        items=items,
        pagination=PaginationMeta(
            page=page,
            limit=limit,
            total=total,
            totalPages=total_pages
        )
    )
    return APIResponse.ok(
        data=paginated,
        message="Loyalty history retrieved successfully",
        request_id=request_id
    )

@router.get("/users/{user_id}", response_model=APIResponse[LoyaltyMemberResponse])
async def get_user_loyalty(
    user_id: UUID,
    admin: AuthUser = Depends(require_admin),
    service: LoyaltyService = Depends(get_loyalty_service),
    request_id: str = Depends(get_request_id)
):
    member = await service.get_member_by_user_id(user_id)
    data = LoyaltyMemberResponse.model_validate(member)
    return APIResponse.ok(
        data=data,
        message="Loyalty member retrieved successfully",
        request_id=request_id
    )

@router.post("/users/{user_id}/adjustments", response_model=APIResponse[LoyaltyMemberResponse])
async def adjust_user_loyalty(
    user_id: UUID,
    dto: LoyaltyAdjustmentRequest,
    admin: AuthUser = Depends(require_admin),
    service: LoyaltyService = Depends(get_loyalty_service),
    request_id: str = Depends(get_request_id)
):
    updated = await service.adjust_points(user_id, dto)
    data = LoyaltyMemberResponse.model_validate(updated)
    return APIResponse.ok(
        data=data,
        message="Loyalty adjustment recorded",
        request_id=request_id
    )

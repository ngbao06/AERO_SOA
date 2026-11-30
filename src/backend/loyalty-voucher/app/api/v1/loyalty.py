from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List
from uuid import UUID

from app.core.database import get_db_session
from app.core.dependencies import require_auth, require_admin, require_internal, get_request_id, AuthUser
from app.models.postgres_models import LoyaltyTierEnum
from app.repositories.postgres.loyalty_member_repository import LoyaltyMemberRepository
from app.repositories.postgres.tier_rule_repository import TierRuleRepository
from app.repositories.postgres.voucher_repository import VoucherRepository
from app.repositories.mongo.loyalty_history_repository import LoyaltyHistoryRepository
from app.services.loyalty_service import LoyaltyService
from app.controllers.loyalty_controller import LoyaltyController
from app.schemas.loyalty import (
    LoyaltyMemberResponse,
    LoyaltyAdjustmentRequest,
    LoyaltyAdjustmentResponse,
    LoyaltyHistoryItemResponse
)
from app.schemas.envelope import APIResponse, PaginatedData

router = APIRouter(prefix="/api/v1/loyalty", tags=["Loyalty"])

def get_loyalty_controller(session: AsyncSession = Depends(get_db_session)) -> LoyaltyController:
    service = LoyaltyService(
        member_repo=LoyaltyMemberRepository(session),
        tier_rule_repo=TierRuleRepository(session),
        voucher_repo=VoucherRepository(session),
        history_repo=LoyaltyHistoryRepository()
    )
    return LoyaltyController(service)

@router.get("/me", response_model=APIResponse[LoyaltyMemberResponse])
async def get_my_loyalty(
    user: AuthUser = Depends(require_auth),
    controller: LoyaltyController = Depends(get_loyalty_controller),
    request_id: str = Depends(get_request_id)
):
    return await controller.get_my_loyalty(user.user_id, request_id)

@router.get("/me/history", response_model=APIResponse[PaginatedData[LoyaltyHistoryItemResponse]])
async def get_my_loyalty_history(
    page: int = Query(1, ge=1, description="Page number"),
    pageSize: int = Query(20, ge=1, le=100, description="Items per page"),
    user: AuthUser = Depends(require_auth),
    controller: LoyaltyController = Depends(get_loyalty_controller),
    request_id: str = Depends(get_request_id)
):
    return await controller.get_my_loyalty_history(user.user_id, page, pageSize, request_id)

@router.get("/users/{user_id}", response_model=APIResponse[LoyaltyMemberResponse])
async def get_user_loyalty(
    user_id: UUID,
    admin: AuthUser = Depends(require_admin),
    controller: LoyaltyController = Depends(get_loyalty_controller),
    request_id: str = Depends(get_request_id)
):
    return await controller.get_user_loyalty(user_id, request_id)

@router.post("/users/{user_id}/adjustments", response_model=APIResponse[LoyaltyAdjustmentResponse], status_code=status.HTTP_201_CREATED)
async def adjust_user_loyalty(
    user_id: UUID,
    dto: LoyaltyAdjustmentRequest,
    admin: AuthUser = Depends(require_admin),
    controller: LoyaltyController = Depends(get_loyalty_controller),
    request_id: str = Depends(get_request_id)
):
    return await controller.adjust_user_loyalty(user_id, dto, request_id)


@router.get("/internal/members/by-tiers", response_model=APIResponse[dict])
async def get_members_by_tiers_internal(
    tiers: List[LoyaltyTierEnum] = Query(..., min_length=1, description="Target loyalty tiers"),
    internal_guard: bool = Depends(require_internal),
    controller: LoyaltyController = Depends(get_loyalty_controller),
    request_id: str = Depends(get_request_id),
):
    return await controller.get_members_by_tiers(tiers, request_id)

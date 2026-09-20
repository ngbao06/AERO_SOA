from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List
from uuid import UUID
import math

from app.core.database import get_db_session
from app.core.dependencies import get_current_user, require_admin, get_request_id, AuthUser
from app.repositories.postgres.tier_rule_repository import TierRuleRepository
from app.services.tier_rule_service import TierRuleService
from app.schemas.tier_rule import TierRuleCreate, TierRuleUpdate, TierRuleStatusUpdate, TierRuleResponse
from app.schemas.envelope import APIResponse

router = APIRouter(prefix="/api/v1/tier-rules", tags=["Tier Rules"])

def get_tier_rule_service(session: AsyncSession = Depends(get_db_session)) -> TierRuleService:
    repository = TierRuleRepository(session)
    return TierRuleService(repository)

@router.get("", response_model=APIResponse[List[TierRuleResponse]])
async def get_active_tier_rules(
    service: TierRuleService = Depends(get_tier_rule_service),
    request_id: str = Depends(get_request_id)
):
    rules = await service.get_active_rules()
    data = [TierRuleResponse.model_validate(r) for r in rules]
    return APIResponse.ok(
        data=data,
        message="Active tier rules retrieved successfully",
        request_id=request_id
    )

@router.post("", response_model=APIResponse[TierRuleResponse], status_code=status.HTTP_201_CREATED)
async def create_tier_rule(
    dto: TierRuleCreate,
    admin: AuthUser = Depends(require_admin),
    service: TierRuleService = Depends(get_tier_rule_service),
    request_id: str = Depends(get_request_id)
):
    rule = await service.create_rule(dto)
    data = TierRuleResponse.model_validate(rule)
    return APIResponse.ok(
        data=data,
        message="Tier rule created successfully",
        request_id=request_id
    )

@router.patch("/{rule_id}", response_model=APIResponse[TierRuleResponse])
async def update_tier_rule(
    rule_id: UUID,
    dto: TierRuleUpdate,
    admin: AuthUser = Depends(require_admin),
    service: TierRuleService = Depends(get_tier_rule_service),
    request_id: str = Depends(get_request_id)
):
    rule = await service.update_rule(rule_id, dto)
    data = TierRuleResponse.model_validate(rule)
    return APIResponse.ok(
        data=data,
        message="Tier rule updated successfully",
        request_id=request_id
    )

@router.patch("/{rule_id}/status", response_model=APIResponse[TierRuleResponse])
async def update_tier_rule_status(
    rule_id: UUID,
    dto: TierRuleStatusUpdate,
    admin: AuthUser = Depends(require_admin),
    service: TierRuleService = Depends(get_tier_rule_service),
    request_id: str = Depends(get_request_id)
):
    rule = await service.update_status(rule_id, dto)
    data = TierRuleResponse.model_validate(rule)
    return APIResponse.ok(
        data=data,
        message="Tier rule status updated successfully",
        request_id=request_id
    )

@router.delete("/{rule_id}", response_model=APIResponse[None])
async def delete_tier_rule(
    rule_id: UUID,
    admin: AuthUser = Depends(require_admin),
    service: TierRuleService = Depends(get_tier_rule_service),
    request_id: str = Depends(get_request_id)
):
    await service.delete_rule(rule_id)
    return APIResponse.ok(
        data=None,
        message="Tier rule deleted successfully",
        request_id=request_id
    )

from fastapi import APIRouter, Depends, status, Request
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List
from uuid import UUID

from app.core.database import get_db_session
from app.core.dependencies import require_admin, get_request_id, AuthUser
from app.repositories.postgres.tier_rule_repository import TierRuleRepository
from app.services.tier_rule_service import TierRuleService
from app.controllers.tier_rule_controller import TierRuleController
from app.schemas.tier_rule import TierRuleCreate, TierRuleUpdate, TierRuleStatusUpdate, TierRuleResponse, TierRuleListResponse
from app.schemas.envelope import APIResponse
from fastapi import Response

router = APIRouter(prefix="/api/v1/tier-rules", tags=["Tier Rules"])

def get_tier_rule_controller(session: AsyncSession = Depends(get_db_session)) -> TierRuleController:
    repository = TierRuleRepository(session)
    service = TierRuleService(repository)
    return TierRuleController(service)

@router.get("", response_model=APIResponse[TierRuleListResponse])
async def get_active_tier_rules(
    controller: TierRuleController = Depends(get_tier_rule_controller),
    request_id: str = Depends(get_request_id)
):
    return await controller.get_active_tier_rules(request_id)

@router.post("", response_model=APIResponse[TierRuleResponse], status_code=status.HTTP_201_CREATED)
async def create_tier_rule(
    dto: TierRuleCreate,
    admin: AuthUser = Depends(require_admin),
    controller: TierRuleController = Depends(get_tier_rule_controller),
    request_id: str = Depends(get_request_id)
):
    return await controller.create_tier_rule(dto, request_id)

@router.patch("/{rule_id}", response_model=APIResponse[TierRuleResponse])
async def update_tier_rule(
    rule_id: UUID,
    dto: TierRuleUpdate,
    admin: AuthUser = Depends(require_admin),
    controller: TierRuleController = Depends(get_tier_rule_controller),
    request_id: str = Depends(get_request_id)
):
    return await controller.update_tier_rule(rule_id, dto, request_id)

@router.patch("/{rule_id}/status", response_model=APIResponse[TierRuleResponse])
async def update_tier_rule_status(
    rule_id: UUID,
    dto: TierRuleStatusUpdate,
    admin: AuthUser = Depends(require_admin),
    controller: TierRuleController = Depends(get_tier_rule_controller),
    request_id: str = Depends(get_request_id)
):
    return await controller.update_tier_rule_status(rule_id, dto, request_id)

@router.delete("/{rule_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_tier_rule(
    rule_id: UUID,
    admin: AuthUser = Depends(require_admin),
    controller: TierRuleController = Depends(get_tier_rule_controller),
    request_id: str = Depends(get_request_id)
):
    await controller.delete_tier_rule(rule_id, request_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)

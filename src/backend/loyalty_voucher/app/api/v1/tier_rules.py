from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.loyalty_voucher.app.core.database import get_db_session
from src.backend.loyalty_voucher.app.schemas.loyalty import (
    TierRuleCreateRequest,
    TierRuleListResponseData,
    TierRuleResponseData,
    TierRuleStatusUpdateRequest,
    TierRuleUpdateRequest,
)
from src.backend.loyalty_voucher.app.services.loyalty_service import LoyaltyService
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.public_id import TierRuleId, public_id_path

router = APIRouter(prefix="/tier-rules", tags=["Tier Rules"])


@router.get("", response_model=ResponseEnvelope[TierRuleListResponseData])
async def list_tier_rules(db: AsyncSession = Depends(get_db_session)):
    service = LoyaltyService(db)
    items = await service.list_tier_rules()
    return ResponseEnvelope.success_response(data=TierRuleListResponseData(items=items))


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[TierRuleResponseData],
)
async def create_tier_rule(
    req: TierRuleCreateRequest,
    db: AsyncSession = Depends(get_db_session),
):
    service = LoyaltyService(db)
    data = await service.create_tier_rule(req)
    return ResponseEnvelope.success_response(data=data)


@router.patch("/{ruleId}", response_model=ResponseEnvelope[TierRuleResponseData])
async def update_tier_rule(
    req: TierRuleUpdateRequest,
    rule_id: TierRuleId = public_id_path("TIR", "ruleId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = LoyaltyService(db)
    data = await service.update_tier_rule(rule_id, req)
    return ResponseEnvelope.success_response(data=data)


@router.delete("/{ruleId}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_tier_rule(
    rule_id: TierRuleId = public_id_path("TIR", "ruleId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = LoyaltyService(db)
    await service.delete_tier_rule(rule_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.patch("/{ruleId}/status", response_model=ResponseEnvelope[TierRuleResponseData])
async def update_tier_rule_status(
    req: TierRuleStatusUpdateRequest,
    rule_id: TierRuleId = public_id_path("TIR", "ruleId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = LoyaltyService(db)
    data = await service.update_tier_rule_status(rule_id, req)
    return ResponseEnvelope.success_response(data=data)

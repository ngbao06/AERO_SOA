from typing import List

from fastapi import APIRouter, status

from src.backend.loyalty_voucher.app.schemas.loyalty import (
    TierRuleCreateRequest,
    TierRuleResponseData,
)
from src.backend.shared.envelopes.response import ResponseEnvelope

router = APIRouter(prefix="/tier-rules", tags=["Tier Rules"])


@router.get("", response_model=ResponseEnvelope[List[TierRuleResponseData]])
async def list_tier_rules():
    items = [
        TierRuleResponseData(
            tierId="tier_001",
            tierName="SILVER",
            minPoints=0,
            pointMultiplier=1.0,
            description="Silver entry tier",
        ),
        TierRuleResponseData(
            tierId="tier_002",
            tierName="GOLD",
            minPoints=5000,
            pointMultiplier=1.5,
            description="Gold tier with 1.5x points accrual",
        ),
        TierRuleResponseData(
            tierId="tier_003",
            tierName="DIAMOND",
            minPoints=15000,
            pointMultiplier=2.0,
            description="Diamond top tier with 2.0x points and priority baggage",
        ),
    ]
    return ResponseEnvelope.ok(data=items)


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[TierRuleResponseData],
)
async def create_tier_rule(req: TierRuleCreateRequest):
    data = TierRuleResponseData(
        tierId="tier_new_123",
        tierName=req.tier_name,
        minPoints=req.min_points,
        pointMultiplier=req.point_multiplier,
        description=req.description,
    )
    return ResponseEnvelope.ok(data=data)


@router.put("/{tier_id}", response_model=ResponseEnvelope[TierRuleResponseData])
async def update_tier_rule(tier_id: str, req: TierRuleCreateRequest):
    data = TierRuleResponseData(
        tierId=tier_id,
        tierName=req.tier_name,
        minPoints=req.min_points,
        pointMultiplier=req.point_multiplier,
        description=req.description,
    )
    return ResponseEnvelope.ok(data=data)

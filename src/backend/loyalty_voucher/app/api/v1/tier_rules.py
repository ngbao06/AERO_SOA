from typing import List

from fastapi import APIRouter, Path, status

from src.backend.loyalty_voucher.app.schemas.loyalty import (
    TierRuleCreateRequest,
    TierRuleResponseData,
    TierRuleStatusUpdateRequest,
    TierRuleUpdateRequest,
)
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions import NotImplementedException

router = APIRouter(prefix="/tier-rules", tags=["Tier Rules"])


@router.get("", response_model=ResponseEnvelope[List[TierRuleResponseData]])
async def list_tier_rules():
    raise NotImplementedException("Database-backed tier rule listing is not implemented yet in Sprint 2.")


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[TierRuleResponseData],
)
async def create_tier_rule(req: TierRuleCreateRequest):
    raise NotImplementedException("Creating tier rule is not implemented yet in Sprint 2.")


@router.patch("/{ruleId}", response_model=ResponseEnvelope[TierRuleResponseData])
async def update_tier_rule(
    rule_id: str = Path(..., alias="ruleId"),
    req: TierRuleUpdateRequest = None,
):
    raise NotImplementedException("Updating tier rule is not implemented yet in Sprint 2.")


@router.delete("/{ruleId}", response_model=ResponseEnvelope[dict])
async def delete_tier_rule(rule_id: str = Path(..., alias="ruleId")):
    raise NotImplementedException("Deleting tier rule is not implemented yet in Sprint 2.")


@router.patch("/{ruleId}/status", response_model=ResponseEnvelope[TierRuleResponseData])
async def update_tier_rule_status(
    rule_id: str = Path(..., alias="ruleId"),
    req: TierRuleStatusUpdateRequest = None,
):
    raise NotImplementedException("Updating tier rule status is not implemented yet in Sprint 2.")

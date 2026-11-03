from typing import List

from fastapi import APIRouter, Path

from src.backend.loyalty_voucher.app.schemas.loyalty import (
    LoyaltyAdjustmentData,
    LoyaltyAdjustmentRequest,
    LoyaltyHistoryItemData,
    LoyaltyProfileResponseData,
)
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions import NotImplementedException

router = APIRouter(prefix="/loyalty", tags=["Loyalty"])


@router.get("/me", response_model=ResponseEnvelope[LoyaltyProfileResponseData])
async def get_my_loyalty_profile():
    raise NotImplementedException("Member profile retrieval requires auth JWT claims, not implemented yet in Sprint 2.")


@router.get("/me/history", response_model=ResponseEnvelope[List[LoyaltyHistoryItemData]])
async def get_my_loyalty_history():
    raise NotImplementedException("Member points history requires auth JWT claims, not implemented yet in Sprint 2.")


@router.get("/users/{userId}", response_model=ResponseEnvelope[LoyaltyProfileResponseData])
async def get_user_loyalty_profile(user_id: str = Path(..., alias="userId")):
    raise NotImplementedException("User loyalty profile lookup is not implemented yet in Sprint 2.")


@router.post(
    "/users/{userId}/adjustments", response_model=ResponseEnvelope[LoyaltyAdjustmentData]
)
async def adjust_user_loyalty_points(
    user_id: str = Path(..., alias="userId"),
    req: LoyaltyAdjustmentRequest = None,
):
    raise NotImplementedException("Manual loyalty points adjustment is not implemented yet in Sprint 2.")

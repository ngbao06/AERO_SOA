from typing import List

from fastapi import APIRouter

from src.backend.loyalty_voucher.app.schemas.loyalty import (
    LoyaltyHistoryItemData,
    LoyaltyProfileResponseData,
)
from src.backend.shared.envelopes.response import ResponseEnvelope

router = APIRouter(prefix="/loyalty", tags=["Loyalty"])


@router.get("/profile/{user_id}", response_model=ResponseEnvelope[LoyaltyProfileResponseData])
async def get_loyalty_profile(user_id: str):
    data = LoyaltyProfileResponseData(
        userId=user_id,
        tierName="SILVER",
        currentPoints=1250,
        qualifyingFlights=4,
        multiplier=1.0,
    )
    return ResponseEnvelope.ok(data=data)


@router.get("/history/{user_id}", response_model=ResponseEnvelope[List[LoyaltyHistoryItemData]])
async def get_loyalty_history(user_id: str):
    items = [
        LoyaltyHistoryItemData(
            historyId="hist_001",
            points=300,
            activityType="FLIGHT_ACCRUAL",
            description="Accrual from flight VN123 (Economy)",
            createdAt="2026-10-20T10:00:00Z",
        )
    ]
    return ResponseEnvelope.ok(data=items)

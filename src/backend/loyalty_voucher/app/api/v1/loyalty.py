from typing import List, Optional

from fastapi import APIRouter, Depends, Header, Path
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.loyalty_voucher.app.core.database import get_db_session
from src.backend.loyalty_voucher.app.schemas.loyalty import (
    LoyaltyAdjustmentData,
    LoyaltyAdjustmentRequest,
    LoyaltyHistoryItemData,
    LoyaltyProfileResponseData,
)
from src.backend.loyalty_voucher.app.services.loyalty_service import LoyaltyService
from src.backend.shared.envelopes.response import ResponseEnvelope

router = APIRouter(prefix="/loyalty", tags=["Loyalty"])


@router.get("/me", response_model=ResponseEnvelope[LoyaltyProfileResponseData])
async def get_my_loyalty_profile(
    x_user_id: Optional[str] = Header("00000000-0000-0000-0000-000000000001", alias="X-User-Id"),
    db: AsyncSession = Depends(get_db_session),
):
    service = LoyaltyService(db)
    data = await service.get_profile(x_user_id or "00000000-0000-0000-0000-000000000001")
    return ResponseEnvelope.success_response(data=data)


@router.get("/me/history", response_model=ResponseEnvelope[List[LoyaltyHistoryItemData]])
async def get_my_loyalty_history(
    x_user_id: Optional[str] = Header("00000000-0000-0000-0000-000000000001", alias="X-User-Id"),
    db: AsyncSession = Depends(get_db_session),
):
    service = LoyaltyService(db)
    data = await service.get_history(x_user_id or "00000000-0000-0000-0000-000000000001")
    return ResponseEnvelope.success_response(data=data)


@router.get("/users/{userId}", response_model=ResponseEnvelope[LoyaltyProfileResponseData])
async def get_user_loyalty_profile(
    user_id: str = Path(..., alias="userId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = LoyaltyService(db)
    data = await service.get_profile(user_id)
    return ResponseEnvelope.success_response(data=data)


@router.post(
    "/users/{userId}/adjustments", response_model=ResponseEnvelope[LoyaltyAdjustmentData]
)
async def adjust_user_loyalty_points(
    req: LoyaltyAdjustmentRequest,
    user_id: str = Path(..., alias="userId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = LoyaltyService(db)
    data = await service.adjust_points(
        user_id_str=user_id,
        adj_type=req.type,
        points=req.points,
        reason=req.reason,
        reference_id=req.reference_id,
    )
    return ResponseEnvelope.success_response(data=data)

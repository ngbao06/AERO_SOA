from typing import List, Optional

from fastapi import APIRouter, Depends, Header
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
from src.backend.shared.exceptions.base import AppException, ErrorCode
from src.backend.shared.public_id import UserId, public_id_path

router = APIRouter(prefix="/loyalty", tags=["Loyalty"])


@router.get("/me", response_model=ResponseEnvelope[LoyaltyProfileResponseData])
async def get_my_loyalty_profile(
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    db: AsyncSession = Depends(get_db_session),
):
    if not x_user_id or x_user_id in ("undefined", "null"):
        raise AppException(
            code=ErrorCode.UNAUTHORIZED,
            message="Authentication required.",
            status_code=401,
        )
    service = LoyaltyService(db)
    data = await service.get_profile(x_user_id)
    return ResponseEnvelope.success_response(data=data)


@router.get("/me/history", response_model=ResponseEnvelope[List[LoyaltyHistoryItemData]])
async def get_my_loyalty_history(
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    db: AsyncSession = Depends(get_db_session),
):
    if not x_user_id or x_user_id in ("undefined", "null"):
        raise AppException(
            code=ErrorCode.UNAUTHORIZED,
            message="Authentication required.",
            status_code=401,
        )
    service = LoyaltyService(db)
    data = await service.get_history(x_user_id)
    return ResponseEnvelope.success_response(data=data)


@router.get("/users/{userId}", response_model=ResponseEnvelope[LoyaltyProfileResponseData])
async def get_user_loyalty_profile(
    user_id: UserId = public_id_path("USR", "userId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = LoyaltyService(db)
    data = await service.get_profile(user_id)
    return ResponseEnvelope.success_response(data=data)


@router.post("/users/{userId}/adjustments", response_model=ResponseEnvelope[LoyaltyAdjustmentData])
async def adjust_user_loyalty_points(
    req: LoyaltyAdjustmentRequest,
    user_id: UserId = public_id_path("USR", "userId"),
    x_user_role: Optional[str] = Header(None, alias="X-User-Role"),
    db: AsyncSession = Depends(get_db_session),
):
    if x_user_role != "ADMIN":
        raise AppException(
            code=ErrorCode.FORBIDDEN,
            message="Only administrators can adjust loyalty points.",
            status_code=403,
        )
    service = LoyaltyService(db)
    data = await service.adjust_points(
        user_id_str=user_id,
        adj_type=req.type,
        points=req.points,
        reason=req.reason,
        reference_id=req.reference_id,
    )
    return ResponseEnvelope.success_response(data=data)

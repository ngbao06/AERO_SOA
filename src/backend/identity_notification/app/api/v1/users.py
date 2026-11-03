from typing import List

from fastapi import APIRouter, Query

from src.backend.identity_notification.app.schemas.user import (
    UpdateUserStatusRequest,
    UserDetailResponseData,
)
from src.backend.shared.envelopes.response import PaginationMeta, ResponseEnvelope

router = APIRouter(prefix="/users", tags=["User Management"])


@router.get("", response_model=ResponseEnvelope[List[UserDetailResponseData]])
async def list_users(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
):
    users = [
        UserDetailResponseData(
            userId="usr_sample_123456",
            email="passenger@example.com",
            fullName="Nguyen Van A",
            role="CUSTOMER",
            status="ACTIVE",
            createdAt="2026-09-10T08:30:00Z",
        )
    ]
    meta = PaginationMeta(page=page, limit=limit, total=1, totalPages=1)
    return ResponseEnvelope.ok(data=users, pagination=meta)


@router.get("/{user_id}", response_model=ResponseEnvelope[UserDetailResponseData])
async def get_user_detail(user_id: str):
    user = UserDetailResponseData(
        userId=user_id,
        email="passenger@example.com",
        fullName="Nguyen Van A",
        role="CUSTOMER",
        status="ACTIVE",
        createdAt="2026-09-10T08:30:00Z",
    )
    return ResponseEnvelope.ok(data=user)


@router.patch("/{user_id}/status", response_model=ResponseEnvelope[UserDetailResponseData])
async def update_user_status(user_id: str, req: UpdateUserStatusRequest):
    user = UserDetailResponseData(
        userId=user_id,
        email="passenger@example.com",
        fullName="Nguyen Van A",
        role="CUSTOMER",
        status=req.status,
        createdAt="2026-09-10T08:30:00Z",
        updatedAt="2026-09-10T09:00:00Z",
    )
    return ResponseEnvelope.ok(data=user)

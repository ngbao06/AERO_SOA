from typing import List, Optional

from fastapi import APIRouter, Depends, Header, Query
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.identity_notification.app.core.database import get_db_session
from src.backend.identity_notification.app.schemas.user import (
    AdminUpdateRoleData,
    AdminUpdateRoleRequest,
    AdminUpdateStatusData,
    AdminUpdateStatusRequest,
    ChangeEmailData,
    ChangeEmailRequest,
    ChangePasswordRequest,
    UpdateProfileRequest,
    UserProfile,
    VerifyEmailChangeData,
    VerifyEmailChangeRequest,
)
from src.backend.identity_notification.app.services.user_service import UserService
from src.backend.shared.envelopes.response import PaginationMeta, ResponseEnvelope
from src.backend.shared.exceptions.base import NotImplementedException
from src.backend.shared.public_id import UserId, public_id_path

router = APIRouter(prefix="/users", tags=["User Management"])


@router.get("", response_model=ResponseEnvelope[List[UserProfile]], operation_id="listUsers")
async def list_users(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    page_size: Optional[int] = Query(None, alias="pageSize", ge=1, le=100),
    email: Optional[str] = Query(None),
    role: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db_session),
):
    eff_limit = page_size if page_size is not None else limit
    service = UserService(db)
    users, total = await service.list_users(page, eff_limit, email=email, role=role, status=status)
    meta = PaginationMeta(
        page=page, limit=eff_limit, total=total, totalPages=(total + eff_limit - 1) // eff_limit if eff_limit else 1
    )
    return ResponseEnvelope.ok(data=users, pagination=meta)


@router.get("/me", response_model=ResponseEnvelope[UserProfile], operation_id="getMyProfile")
async def get_my_profile(
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    db: AsyncSession = Depends(get_db_session),
):
    if not x_user_id:
        return ResponseEnvelope.fail(code="UNAUTHORIZED", message="Authentication required")
    service = UserService(db)
    user = await service.get_user_by_id(x_user_id)
    return ResponseEnvelope.ok(data=user)


@router.patch("/me", response_model=ResponseEnvelope[UserProfile], operation_id="updateMyProfile")
async def update_my_profile(
    req: UpdateProfileRequest,
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    db: AsyncSession = Depends(get_db_session),
):
    if not x_user_id:
        return ResponseEnvelope.fail(code="UNAUTHORIZED", message="Authentication required")
    service = UserService(db)
    user = await service.update_profile(x_user_id, req)
    return ResponseEnvelope.ok(data=user)


@router.post(
    "/me/change-email",
    response_model=ResponseEnvelope[ChangeEmailData],
    operation_id="requestEmailChange",
)
async def request_email_change(req: ChangeEmailRequest):
    raise NotImplementedException(
        "Email change request with OTP verification not implemented yet in Sprint 2."
    )


@router.post(
    "/me/change-password", response_model=ResponseEnvelope[dict], operation_id="changeMyPassword"
)
async def change_my_password(
    req: ChangePasswordRequest,
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    db: AsyncSession = Depends(get_db_session),
):
    if not x_user_id:
        return ResponseEnvelope.fail(code="UNAUTHORIZED", message="Authentication required")
    service = UserService(db)
    await service.change_password(x_user_id, req)
    return ResponseEnvelope.ok(data={"message": "Password changed successfully"})


@router.post(
    "/me/verify-email-change",
    response_model=ResponseEnvelope[VerifyEmailChangeData],
    operation_id="verifyEmailChange",
)
async def verify_email_change(req: VerifyEmailChangeRequest):
    raise NotImplementedException("Email change verification not implemented yet in Sprint 2.")


@router.get("/{userId}", response_model=ResponseEnvelope[UserProfile], operation_id="getUserById")
async def get_user_detail(
    user_id: UserId = public_id_path("USR", "userId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = UserService(db)
    user = await service.get_user_by_id(user_id)
    return ResponseEnvelope.ok(data=user)


@router.delete("/{userId}", response_model=ResponseEnvelope[dict], operation_id="deleteUser")
async def delete_user(
    user_id: UserId = public_id_path("USR", "userId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = UserService(db)
    await service.delete_user(user_id)
    return ResponseEnvelope.ok(data={"message": f"User {user_id} deleted successfully"})


@router.patch(
    "/{userId}/role",
    response_model=ResponseEnvelope[AdminUpdateRoleData],
    operation_id="updateUserRole",
)
async def update_user_role(
    user_id: UserId = public_id_path("USR", "userId"),
    req: AdminUpdateRoleRequest = None,
    db: AsyncSession = Depends(get_db_session),
):
    service = UserService(db)
    data = await service.update_role(user_id, req)
    return ResponseEnvelope.ok(data=data)


@router.patch(
    "/{userId}/status",
    response_model=ResponseEnvelope[AdminUpdateStatusData],
    operation_id="updateUserStatus",
)
async def update_user_status(
    user_id: UserId = public_id_path("USR", "userId"),
    req: AdminUpdateStatusRequest = None,
    db: AsyncSession = Depends(get_db_session),
):
    service = UserService(db)
    data = await service.update_status(user_id, req)
    return ResponseEnvelope.ok(data=data)

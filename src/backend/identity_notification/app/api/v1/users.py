from typing import List

from fastapi import APIRouter, Path, Query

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
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions.base import NotImplementedException

router = APIRouter(prefix="/users", tags=["User Management"])


@router.get("", response_model=ResponseEnvelope[List[UserProfile]], operation_id="listUsers")
async def list_users(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
):
    raise NotImplementedException("Database-backed user listing is not implemented yet in Sprint 2.")


@router.get("/me", response_model=ResponseEnvelope[UserProfile], operation_id="getMyProfile")
async def get_my_profile():
    raise NotImplementedException("User profile retrieval is not implemented yet in Sprint 2.")


@router.patch("/me", response_model=ResponseEnvelope[UserProfile], operation_id="updateMyProfile")
async def update_my_profile(req: UpdateProfileRequest):
    raise NotImplementedException("User profile update is not implemented yet in Sprint 2.")


@router.post(
    "/me/change-email", response_model=ResponseEnvelope[ChangeEmailData], operation_id="requestEmailChange"
)
async def request_email_change(req: ChangeEmailRequest):
    raise NotImplementedException("Email change request is not implemented yet in Sprint 2.")


@router.post("/me/change-password", response_model=ResponseEnvelope[dict], operation_id="changeMyPassword")
async def change_my_password(req: ChangePasswordRequest):
    raise NotImplementedException("Password change is not implemented yet in Sprint 2.")


@router.post(
    "/me/verify-email-change",
    response_model=ResponseEnvelope[VerifyEmailChangeData],
    operation_id="verifyEmailChange",
)
async def verify_email_change(req: VerifyEmailChangeRequest):
    raise NotImplementedException("Email change verification is not implemented yet in Sprint 2.")


@router.get("/{userId}", response_model=ResponseEnvelope[UserProfile], operation_id="getUserById")
async def get_user_detail(user_id: str = Path(..., alias="userId")):
    raise NotImplementedException("Database-backed user lookup is not implemented yet in Sprint 2.")


@router.delete("/{userId}", response_model=ResponseEnvelope[dict], operation_id="deleteUser")
async def delete_user(user_id: str = Path(..., alias="userId")):
    raise NotImplementedException("User soft deletion is not implemented yet in Sprint 2.")


@router.patch(
    "/{userId}/role",
    response_model=ResponseEnvelope[AdminUpdateRoleData],
    operation_id="updateUserRole",
)
async def update_user_role(
    user_id: str = Path(..., alias="userId"),
    req: AdminUpdateRoleRequest = None,
):
    raise NotImplementedException("User role update is not implemented yet in Sprint 2.")


@router.patch(
    "/{userId}/status",
    response_model=ResponseEnvelope[AdminUpdateStatusData],
    operation_id="updateUserStatus",
)
async def update_user_status(
    user_id: str = Path(..., alias="userId"),
    req: AdminUpdateStatusRequest = None,
):
    raise NotImplementedException("User status update is not implemented yet in Sprint 2.")

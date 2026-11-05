from datetime import datetime, timezone
from typing import List, Optional, Tuple

from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.identity_notification.app.core.security import (
    decrypt_document,
    encrypt_document,
    hash_password,
    verify_password,
)
from src.backend.identity_notification.app.models.user import UserModel
from src.backend.identity_notification.app.repositories.user_repository import UserRepository
from src.backend.identity_notification.app.schemas.user import (
    AdminUpdateRoleData,
    AdminUpdateRoleRequest,
    AdminUpdateStatusData,
    AdminUpdateStatusRequest,
    ChangePasswordRequest,
    UpdateProfileRequest,
    UserProfile,
)
from src.backend.shared.exceptions.base import AppException, ErrorCode


class UserService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.user_repo = UserRepository(session)

    def _to_profile(self, user: UserModel) -> UserProfile:
        doc_plaintext = (
            decrypt_document(user.identity_document_encrypted)
            if user.identity_document_encrypted
            else None
        )
        return UserProfile(
            id=str(user.id),
            userId=str(user.id),
            email=user.email,
            fullName=user.full_name,
            role=user.role,
            status=user.status,
            phone=user.phone,
            dateOfBirth=user.date_of_birth.isoformat() if user.date_of_birth else None,
            identityDocument=doc_plaintext,
            createdAt=user.created_at.isoformat() if user.created_at else None,
        )

    async def list_users(
        self,
        page: int = 1,
        limit: int = 20,
        email: Optional[str] = None,
        role: Optional[str] = None,
        status: Optional[str] = None,
    ) -> Tuple[List[UserProfile], int]:
        users, total = await self.user_repo.list_users(
            page=page, limit=limit, email=email, role=role, status=status
        )
        return [self._to_profile(u) for u in users], total

    async def get_user_by_id(self, user_id: int) -> UserProfile:
        user = await self.user_repo.get_by_id(user_id)
        if not user:
            raise AppException(
                code=ErrorCode.USER_NOT_FOUND,
                message=f"User with ID {user_id} was not found.",
                status_code=404,
            )
        return self._to_profile(user)

    async def update_profile(self, user_id: int, req: UpdateProfileRequest) -> UserProfile:
        user = await self.user_repo.get_by_id(user_id)
        if not user:
            raise AppException(
                code=ErrorCode.USER_NOT_FOUND,
                message=f"User with ID {user_id} was not found.",
                status_code=404,
            )
        if req.full_name is not None:
            user.full_name = req.full_name
        if req.phone is not None:
            user.phone = req.phone
        if req.date_of_birth is not None:
            user.date_of_birth = datetime.strptime(req.date_of_birth, "%Y-%m-%d").date()
        if req.identity_document is not None:
            user.identity_document_encrypted = (
                encrypt_document(req.identity_document) if req.identity_document else None
            )

        await self.session.flush()
        return self._to_profile(user)

    async def change_password(self, user_id: int, req: ChangePasswordRequest) -> None:
        user = await self.user_repo.get_by_id(user_id)
        if not user or not verify_password(user.password_hash or "", req.current_password):
            raise AppException(
                code=ErrorCode.INVALID_CREDENTIALS,
                message="Current password does not match.",
                status_code=400,
            )
        user.password_hash = hash_password(req.new_password)
        await self.session.flush()

    async def update_role(self, user_id: int, req: AdminUpdateRoleRequest) -> AdminUpdateRoleData:
        user = await self.user_repo.get_by_id(user_id)
        if not user:
            raise AppException(
                code=ErrorCode.USER_NOT_FOUND,
                message=f"User with ID {user_id} was not found.",
                status_code=404,
            )
        user.role = req.role
        await self.session.flush()
        return AdminUpdateRoleData(userId=str(user.id), role=user.role)

    async def update_status(
        self, user_id: int, req: AdminUpdateStatusRequest
    ) -> AdminUpdateStatusData:
        user = await self.user_repo.get_by_id(user_id)
        if not user:
            raise AppException(
                code=ErrorCode.USER_NOT_FOUND,
                message=f"User with ID {user_id} was not found.",
                status_code=404,
            )
        user.status = req.status
        await self.session.flush()
        return AdminUpdateStatusData(userId=str(user.id), status=user.status)

    async def delete_user(self, user_id: int) -> None:
        user = await self.user_repo.get_by_id(user_id)
        if not user:
            raise AppException(
                code=ErrorCode.USER_NOT_FOUND,
                message=f"User with ID {user_id} was not found.",
                status_code=404,
            )
        user.deleted_at = datetime.now(timezone.utc)
        user.status = "INACTIVE"
        await self.session.flush()

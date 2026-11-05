from typing import List, Optional, Tuple

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.identity_notification.app.core.security import encrypt_document
from src.backend.identity_notification.app.models.user import UserModel


class UserRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def get_by_id(self, user_id: int) -> Optional[UserModel]:
        stmt = select(UserModel).where(UserModel.id == int(user_id), UserModel.deleted_at.is_(None))
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def get_by_email(self, email: str) -> Optional[UserModel]:
        stmt = select(UserModel).where(
            UserModel.email == email.lower(), UserModel.deleted_at.is_(None)
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def create(
        self,
        email: str,
        password_hash: str,
        full_name: str,
        phone: Optional[str] = None,
        date_of_birth=None,
        identity_document: Optional[str] = None,
        role: str = "PASSENGER",
        status: str = "PENDING_VERIFICATION",
    ) -> UserModel:
        user = UserModel(
            email=email.lower(),
            password_hash=password_hash,
            full_name=full_name,
            phone=phone,
            date_of_birth=date_of_birth,
            identity_document_encrypted=encrypt_document(identity_document)
            if identity_document
            else None,
            role=role,
            status=status,
        )
        self.session.add(user)
        await self.session.flush()
        await self.session.refresh(user)
        return user

    async def list_users(
        self,
        page: int = 1,
        limit: int = 20,
        email: Optional[str] = None,
        role: Optional[str] = None,
        status: Optional[str] = None,
    ) -> Tuple[List[UserModel], int]:
        offset = (page - 1) * limit
        filters = [UserModel.deleted_at.is_(None)]
        if email:
            filters.append(UserModel.email.ilike(f"%{email}%") | UserModel.full_name.ilike(f"%{email}%"))
        if role:
            filters.append(UserModel.role == role)
        if status:
            filters.append(UserModel.status == status)

        count_stmt = select(func.count(UserModel.id)).where(*filters)
        total = (await self.session.execute(count_stmt)).scalar() or 0

        stmt = (
            select(UserModel)
            .where(*filters)
            .order_by(UserModel.created_at.desc())
            .offset(offset)
            .limit(limit)
        )
        result = await self.session.execute(stmt)
        return list(result.scalars().all()), total

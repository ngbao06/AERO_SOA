from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import Optional
from uuid import UUID
from datetime import datetime
from app.models.postgres_models import LoyaltyMember, LoyaltyTierEnum

class LoyaltyMemberRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def get_by_user_id(self, user_id: UUID) -> Optional[LoyaltyMember]:
        stmt = (
            select(LoyaltyMember)
            .where(LoyaltyMember.user_id == user_id)
            .where(LoyaltyMember.deleted_at.is_(None))
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def get_by_user_id_for_update(self, user_id: UUID) -> Optional[LoyaltyMember]:
        stmt = (
            select(LoyaltyMember)
            .where(LoyaltyMember.user_id == user_id)
            .where(LoyaltyMember.deleted_at.is_(None))
            .with_for_update()
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def create(self, user_id: UUID) -> LoyaltyMember:
        from sqlalchemy.exc import IntegrityError
        member = LoyaltyMember(
            user_id=user_id,
            tier=LoyaltyTierEnum.SILVER,
            points_balance=0
        )
        self.session.add(member)
        try:
            await self.session.commit()
            await self.session.refresh(member)
            return member
        except IntegrityError:
            await self.session.rollback()
            existing = await self.get_by_user_id(user_id)
            if existing:
                return existing
            raise

    async def update(self, member: LoyaltyMember, auto_commit: bool = True) -> LoyaltyMember:
        member.updated_at = datetime.utcnow()
        if auto_commit:
            await self.session.commit()
            await self.session.refresh(member)
        else:
            await self.session.flush()
        return member

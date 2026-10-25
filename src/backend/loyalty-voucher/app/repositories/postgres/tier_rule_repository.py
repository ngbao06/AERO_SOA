from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update
from typing import List, Optional
from uuid import UUID
from datetime import datetime, timezone
from app.models.postgres_models import TierRule, TierRuleStatusEnum, LoyaltyTierEnum

class TierRuleRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def get_all_active(self) -> List[TierRule]:
        stmt = (
            select(TierRule)
            .where(TierRule.deleted_at.is_(None))
            .where(TierRule.status == TierRuleStatusEnum.ACTIVE)
            .order_by(TierRule.minimum_points.asc())
        )
        result = await self.session.execute(stmt)
        return list(result.scalars().all())

    async def get_all(self) -> List[TierRule]:
        stmt = (
            select(TierRule)
            .where(TierRule.deleted_at.is_(None))
            .order_by(TierRule.minimum_points.asc())
        )
        result = await self.session.execute(stmt)
        return list(result.scalars().all())

    async def get_by_id(self, rule_id: UUID) -> Optional[TierRule]:
        stmt = (
            select(TierRule)
            .where(TierRule.id == rule_id)
            .where(TierRule.deleted_at.is_(None))
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def get_by_tier(self, tier: LoyaltyTierEnum) -> Optional[TierRule]:
        stmt = (
            select(TierRule)
            .where(TierRule.tier == tier)
            .where(TierRule.deleted_at.is_(None))
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def create(self, rule: TierRule) -> TierRule:
        self.session.add(rule)
        await self.session.commit()
        await self.session.refresh(rule)
        return rule

    async def update(self, rule: TierRule) -> TierRule:
        rule.updated_at = datetime.now(timezone.utc)
        await self.session.commit()
        await self.session.refresh(rule)
        return rule

    async def soft_delete(self, rule: TierRule) -> None:
        rule.deleted_at = datetime.now(timezone.utc)
        await self.session.commit()

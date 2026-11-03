import uuid
from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.loyalty_voucher.app.models.member import LoyaltyMemberModel
from src.backend.loyalty_voucher.app.models.tier_rule import TierRuleModel


class LoyaltyRepository:
    def __init__(self, db: Optional[AsyncSession] = None):
        self.db = db

    async def get_member(self, user_id: uuid.UUID) -> Optional[LoyaltyMemberModel]:
        if not self.db:
            return None
        stmt = select(LoyaltyMemberModel).where(
            LoyaltyMemberModel.user_id == user_id,
            LoyaltyMemberModel.deleted_at.is_(None),
        )
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def get_or_create_member(self, user_id: uuid.UUID) -> LoyaltyMemberModel:
        if not self.db:
            return LoyaltyMemberModel(
                id=uuid.uuid4(),
                user_id=user_id,
                tier="SILVER",
                points_balance=0,
            )
        member = await self.get_member(user_id)
        if not member:
            member = LoyaltyMemberModel(
                user_id=user_id,
                tier="SILVER",
                points_balance=0,
            )
            self.db.add(member)
            await self.db.commit()
            await self.db.refresh(member)
        return member

    async def update_member(self, member: LoyaltyMemberModel) -> LoyaltyMemberModel:
        if not self.db:
            return member
        member.updated_at = datetime.now(timezone.utc)
        await self.db.commit()
        await self.db.refresh(member)
        return member

    async def list_tier_rules(self) -> List[TierRuleModel]:
        if not self.db:
            return []
        stmt = select(TierRuleModel).where(TierRuleModel.deleted_at.is_(None))
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def get_tier_rule_by_id(self, rule_id: uuid.UUID) -> Optional[TierRuleModel]:
        if not self.db:
            return None
        stmt = select(TierRuleModel).where(
            TierRuleModel.id == rule_id,
            TierRuleModel.deleted_at.is_(None),
        )
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def get_tier_rule_by_tier(self, tier: str) -> Optional[TierRuleModel]:
        if not self.db:
            return None
        stmt = select(TierRuleModel).where(
            TierRuleModel.tier == tier,
            TierRuleModel.deleted_at.is_(None),
        )
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def create_tier_rule(self, rule: TierRuleModel) -> TierRuleModel:
        if not self.db:
            return rule
        self.db.add(rule)
        await self.db.commit()
        await self.db.refresh(rule)
        return rule

    async def update_tier_rule(self, rule: TierRuleModel) -> TierRuleModel:
        if not self.db:
            return rule
        rule.updated_at = datetime.now(timezone.utc)
        await self.db.commit()
        await self.db.refresh(rule)
        return rule

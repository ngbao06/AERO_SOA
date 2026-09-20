from typing import List, Optional
from uuid import UUID
from fastapi import HTTPException, status
from app.repositories.postgres.tier_rule_repository import TierRuleRepository
from app.models.postgres_models import TierRule, TierRuleStatusEnum
from app.schemas.tier_rule import TierRuleCreate, TierRuleUpdate, TierRuleStatusUpdate

class TierRuleService:
    def __init__(self, repository: TierRuleRepository):
        self.repository = repository

    async def get_active_rules(self) -> List[TierRule]:
        return await self.repository.get_all_active()

    async def create_rule(self, dto: TierRuleCreate) -> TierRule:
        existing = await self.repository.get_by_tier(dto.tier)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Tier rule for {dto.tier.value} already exists."
            )
        rule = TierRule(
            tier=dto.tier,
            minimum_points=dto.minimum_points,
            minimum_flight_miles=dto.minimum_flight_miles,
            status=dto.status
        )
        return await self.repository.create(rule)

    async def update_rule(self, rule_id: UUID, dto: TierRuleUpdate) -> TierRule:
        rule = await self.repository.get_by_id(rule_id)
        if not rule:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Tier rule not found."
            )
        if dto.minimum_points is not None:
            rule.minimum_points = dto.minimum_points
        if dto.minimum_flight_miles is not None:
            rule.minimum_flight_miles = dto.minimum_flight_miles
        return await self.repository.update(rule)

    async def update_status(self, rule_id: UUID, dto: TierRuleStatusUpdate) -> TierRule:
        rule = await self.repository.get_by_id(rule_id)
        if not rule:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Tier rule not found."
            )
        rule.status = dto.status
        return await self.repository.update(rule)

    async def delete_rule(self, rule_id: UUID) -> None:
        rule = await self.repository.get_by_id(rule_id)
        if not rule:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Tier rule not found."
            )
        await self.repository.soft_delete(rule)

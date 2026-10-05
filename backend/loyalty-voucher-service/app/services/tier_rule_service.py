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
        from sqlalchemy.exc import IntegrityError
        
        # Check if an active rule already exists for this tier
        active_rules = await self.repository.get_all_active()
        for r in active_rules:
            if r.tier == dto.tier:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail=f"An active tier rule for {dto.tier.value} already exists."
                )
                
        rule = TierRule(
            tier=dto.tier,
            minimum_points=dto.minimum_points,
            minimum_flight_miles=dto.minimum_flight_miles,
            status=TierRuleStatusEnum.ACTIVE
        )
        try:
            return await self.repository.create(rule)
        except IntegrityError:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Race condition detected: Tier rule for {dto.tier.value} already exists."
            )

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
            
        if rule.status == dto.status:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="INVALID_STATUS_TRANSITION: Rule is already in the requested status."
            )
            
        if dto.status == TierRuleStatusEnum.INACTIVE:
            # Check if there's another active rule for this tier
            active_rules = await self.repository.get_all_active()
            other_active = [r for r in active_rules if r.tier == rule.tier and r.id != rule.id]
            if not other_active:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Cannot inactivate rule when there is no active replacement for this tier."
                )
                
        if dto.status == TierRuleStatusEnum.ACTIVE:
            # Inactivate any currently active rule for this tier
            active_rules = await self.repository.get_all_active()
            for r in active_rules:
                if r.tier == rule.tier and r.id != rule.id:
                    r.status = TierRuleStatusEnum.INACTIVE
                    await self.repository.update(r)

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

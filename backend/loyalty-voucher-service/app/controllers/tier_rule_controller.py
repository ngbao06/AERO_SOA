from typing import List
from uuid import UUID

from app.services.tier_rule_service import TierRuleService
from app.schemas.tier_rule import TierRuleCreate, TierRuleUpdate, TierRuleStatusUpdate, TierRuleResponse
from app.schemas.envelope import APIResponse

class TierRuleController:
    def __init__(self, service: TierRuleService):
        self.service = service

    async def get_active_tier_rules(self, request_id: str):
        rules = await self.service.get_active_rules()
        data = [TierRuleResponse.model_validate(r) for r in rules]
        return APIResponse.ok(
            data=data,
            message="Active tier rules retrieved successfully",
            request_id=request_id
        )

    async def create_tier_rule(self, dto: TierRuleCreate, request_id: str):
        rule = await self.service.create_rule(dto)
        data = TierRuleResponse.model_validate(rule)
        return APIResponse.ok(
            data=data,
            message="Tier rule created successfully",
            request_id=request_id
        )

    async def update_tier_rule(self, rule_id: UUID, dto: TierRuleUpdate, request_id: str):
        rule = await self.service.update_rule(rule_id, dto)
        data = TierRuleResponse.model_validate(rule)
        return APIResponse.ok(
            data=data,
            message="Tier rule updated successfully",
            request_id=request_id
        )

    async def update_tier_rule_status(self, rule_id: UUID, dto: TierRuleStatusUpdate, request_id: str):
        rule = await self.service.update_status(rule_id, dto)
        data = TierRuleResponse.model_validate(rule)
        return APIResponse.ok(
            data=data,
            message="Tier rule status updated successfully",
            request_id=request_id
        )

    async def delete_tier_rule(self, rule_id: UUID, request_id: str):
        await self.service.delete_rule(rule_id)
        return APIResponse.ok(
            data=None,
            message="Tier rule deleted successfully",
            request_id=request_id
        )

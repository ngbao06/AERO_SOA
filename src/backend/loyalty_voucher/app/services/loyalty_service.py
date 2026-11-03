import uuid
from typing import List, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.loyalty_voucher.app.models.tier_rule import TierRuleModel
from src.backend.loyalty_voucher.app.repositories.loyalty_repository import LoyaltyRepository
from src.backend.loyalty_voucher.app.schemas.loyalty import (
    LoyaltyAdjustmentData,
    LoyaltyHistoryItemData,
    LoyaltyProfileResponseData,
    TierRuleCreateRequest,
    TierRuleResponseData,
    TierRuleStatusUpdateRequest,
    TierRuleUpdateRequest,
)
from src.backend.shared.exceptions.base import AppException, ErrorCode


class LoyaltyService:
    def __init__(self, db: Optional[AsyncSession] = None):
        self.db = db
        self.repo = LoyaltyRepository(db)

    def _get_multiplier(self, tier: str) -> float:
        t = tier.upper()
        if t == "DIAMOND":
            return 2.0
        elif t == "GOLD":
            return 1.5
        return 1.0

    async def get_profile(self, user_id_str: str) -> LoyaltyProfileResponseData:
        try:
            u_id = uuid.UUID(user_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid user ID format: '{user_id_str}'. Must be a valid UUID.",
                status_code=400,
            )

        member = await self.repo.get_or_create_member(u_id)

        if not member:
            return LoyaltyProfileResponseData(
                userId=user_id_str,
                tierName="SILVER",
                currentPoints=0,
                qualifyingFlights=0,
                multiplier=1.0,
            )

        multiplier = self._get_multiplier(member.tier)
        return LoyaltyProfileResponseData(
            userId=str(member.user_id),
            tierName=member.tier,
            currentPoints=member.points_balance,
            qualifyingFlights=max(0, member.points_balance // 500),
            multiplier=multiplier,
        )

    async def get_history(self, user_id_str: str) -> List[LoyaltyHistoryItemData]:
        try:
            uuid.UUID(user_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid user ID format: '{user_id_str}'. Must be a valid UUID.",
                status_code=400,
            )
        return []

    async def adjust_points(
        self,
        user_id_str: str,
        adj_type: str,
        points: int,
        reason: str,
        reference_id: Optional[str] = None,
    ) -> LoyaltyAdjustmentData:
        try:
            u_id = uuid.UUID(user_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid user ID format: '{user_id_str}'. Must be a valid UUID.",
                status_code=400,
            )
        member = await self.repo.get_or_create_member(u_id)

        if adj_type.upper() == "EARN":
            member.points_balance += points
        elif adj_type.upper() == "REDEEM":
            if member.points_balance < points:
                raise AppException(
                    code=ErrorCode.VALIDATION_ERROR,
                    message=f"Insufficient points: have {member.points_balance}, requested {points}",
                    status_code=400,
                )
            member.points_balance -= points

        # Auto tier calculation
        if member.points_balance >= 10000:
            member.tier = "DIAMOND"
        elif member.points_balance >= 5000:
            member.tier = "GOLD"
        else:
            member.tier = "SILVER"

        await self.repo.update_member(member)

        return LoyaltyAdjustmentData(
            userId=str(member.user_id),
            type=adj_type.upper(),
            points=points,
            balanceAfter=member.points_balance,
            referenceId=reference_id,
        )

    def _map_tier_rule(self, r: TierRuleModel) -> TierRuleResponseData:
        return TierRuleResponseData(
            id=str(r.id),
            tier=r.tier,
            minimumPoints=r.minimum_points,
            minimumFlightMiles=r.minimum_flight_miles,
            status=r.status,
            ruleId=str(r.id),
            tierName=r.tier,
            minPoints=r.minimum_points,
            pointMultiplier=float(getattr(r, "point_multiplier", 1.0)),
            description=str(getattr(r, "description", "")),
        )

    async def list_tier_rules(self) -> List[TierRuleResponseData]:
        rules = await self.repo.list_tier_rules()
        return [self._map_tier_rule(r) for r in rules]

    async def create_tier_rule(self, req: TierRuleCreateRequest) -> TierRuleResponseData:
        rule = TierRuleModel(
            tier=req.get_tier(),
            minimum_points=req.get_minimum_points(),
            minimum_flight_miles=req.get_minimum_flight_miles(),
            point_multiplier=req.point_multiplier or 1.0,
            description=req.description or "",
            status="ACTIVE",
        )
        await self.repo.create_tier_rule(rule)
        return self._map_tier_rule(rule)

    async def update_tier_rule(self, rule_id_str: str, req: TierRuleUpdateRequest) -> TierRuleResponseData:
        try:
            r_id = uuid.UUID(rule_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid rule ID format: '{rule_id_str}'. Must be a valid UUID.",
                status_code=400,
            )
        rule = await self.repo.get_tier_rule_by_id(r_id)

        if not rule:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Tier rule {rule_id_str} not found.",
                status_code=404,
            )

        if req.tier or req.tier_name:
            rule.tier = (req.tier or req.tier_name).upper()
        if req.get_minimum_points() is not None:
            rule.minimum_points = req.get_minimum_points()
        if req.get_minimum_flight_miles() is not None:
            rule.minimum_flight_miles = req.get_minimum_flight_miles()
        if req.point_multiplier is not None:
            rule.point_multiplier = req.point_multiplier
        if req.description:
            rule.description = req.description

        await self.repo.update_tier_rule(rule)
        return self._map_tier_rule(rule)

    async def update_tier_rule_status(self, rule_id_str: str, req: TierRuleStatusUpdateRequest) -> TierRuleResponseData:
        try:
            r_id = uuid.UUID(rule_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid rule ID format: '{rule_id_str}'. Must be a valid UUID.",
                status_code=400,
            )
        rule = await self.repo.get_tier_rule_by_id(r_id)

        if not rule:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Tier rule {rule_id_str} not found.",
                status_code=404,
            )

        rule.status = req.status.upper()
        await self.repo.update_tier_rule(rule)
        return self._map_tier_rule(rule)

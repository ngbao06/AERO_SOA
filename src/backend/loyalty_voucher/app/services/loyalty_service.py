from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.loyalty_voucher.app.core.mongo import get_loyalty_mongo_db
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
            u_id = int(user_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid user ID format: '{user_id_str}'. Must be a positive integer.",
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

    async def _evaluate_and_update_tier(self, member) -> None:
        """
        Dynamically calculates and updates tier based on active tier_rules in database.
        Sorts active rules by minimum_points descending to find the highest qualifying tier.
        """
        rules = await self.repo.list_tier_rules()
        active_rules = [r for r in rules if getattr(r, "status", "ACTIVE") == "ACTIVE"]
        sorted_rules = sorted(
            active_rules, key=lambda r: getattr(r, "minimum_points", 0), reverse=True
        )
        for rule in sorted_rules:
            if member.points_balance >= rule.minimum_points:
                member.tier = rule.tier
                break

    async def _log_history(
        self,
        user_id: int,
        tx_type: str,
        points_change: int,
        balance_after: int,
        description: str,
        reference_id: Optional[str] = None,
    ) -> None:
        try:
            db = get_loyalty_mongo_db()
            col = db["loyalty_transaction_history"]
            doc = {
                "user_id": str(user_id),
                "transaction_type": tx_type,
                "points_change": points_change,
                "balance_after": balance_after,
                "description": description,
                "booking_id": reference_id,
                "metadata": {"reference_id": reference_id},
                "timestamp": datetime.now(timezone.utc),
            }
            await col.insert_one(doc)
        except Exception:
            pass

    async def get_history(self, user_id_str: str) -> List[LoyaltyHistoryItemData]:
        try:
            u_id = int(user_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid user ID format: '{user_id_str}'. Must be a positive integer.",
                status_code=400,
            )
        try:
            db = get_loyalty_mongo_db()
            col = db["loyalty_transaction_history"]
            cursor = col.find({"user_id": str(u_id)}).sort("timestamp", -1).limit(50)
            items = []
            async for doc in cursor:
                ts = doc.get("timestamp")
                ts_str = ts.isoformat() if isinstance(ts, datetime) else str(ts or "")
                items.append(
                    LoyaltyHistoryItemData(
                        historyId=str(doc.get("_id", "")),
                        points=abs(doc.get("points_change", 0)),
                        activityType=doc.get("transaction_type", "FLIGHT_ACCRUAL"),
                        description=doc.get("description", "Loyalty point transaction"),
                        createdAt=ts_str,
                    )
                )
            return items
        except Exception:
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
            u_id = int(user_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid user ID format: '{user_id_str}'. Must be a positive integer.",
                status_code=400,
            )
        member = await self.repo.get_or_create_member(u_id)

        adj_upper = adj_type.upper()
        if adj_upper == "EARN":
            points_change = points
            member.points_balance += points
        elif adj_upper == "REDEEM":
            if member.points_balance < points:
                raise AppException(
                    code=ErrorCode.VALIDATION_ERROR,
                    message=f"Insufficient points: have {member.points_balance}, requested {points}",
                    status_code=400,
                )
            points_change = -points
            member.points_balance -= points
        else:
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid adjustment type: '{adj_type}'. Must be EARN or REDEEM.",
                status_code=400,
            )

        await self._evaluate_and_update_tier(member)
        try:
            await self.repo.update_member(member)
            if self.db:
                await self.db.commit()
        except Exception:
            if self.db:
                await self.db.rollback()
            raise

        await self._log_history(
            user_id=u_id,
            tx_type=adj_upper,
            points_change=points_change,
            balance_after=member.points_balance,
            description=reason,
            reference_id=reference_id,
        )

        return LoyaltyAdjustmentData(
            userId=str(member.user_id),
            type=adj_upper,
            points=points,
            balanceAfter=member.points_balance,
            referenceId=reference_id,
        )

    async def record_flight(
        self,
        user_id_str: str,
        miles: int,
        seat_class: str,
        flight_id: str,
    ) -> LoyaltyAdjustmentData:
        try:
            u_id = int(user_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid user ID format: '{user_id_str}'. Must be a positive integer.",
                status_code=400,
            )
        member = await self.repo.get_or_create_member(u_id)
        earned = miles * 2 if seat_class and seat_class.upper() == "BUSINESS" else miles
        member.points_balance += earned
        await self._evaluate_and_update_tier(member)
        try:
            await self.repo.update_member(member)
            if self.db:
                await self.db.commit()
        except Exception:
            if self.db:
                await self.db.rollback()
            raise

        await self._log_history(
            user_id=u_id,
            tx_type="EARN",
            points_change=earned,
            balance_after=member.points_balance,
            description=f"Flight miles earned for flight {flight_id} ({seat_class.upper()})",
            reference_id=flight_id,
        )

        return LoyaltyAdjustmentData(
            userId=str(member.user_id),
            type="EARN",
            points=earned,
            balanceAfter=member.points_balance,
            referenceId=flight_id,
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
        tier_str = req.get_tier()
        existing = await self.repo.get_tier_rule_by_tier(tier_str)
        if existing and not existing.deleted_at:
            raise AppException(
                code=ErrorCode.CONFLICT,
                message=f"Active tier rule for '{tier_str}' already exists. Only one active rule per tier is permitted.",
                status_code=409,
            )
        rule = TierRuleModel(
            tier=tier_str,
            minimum_points=req.get_minimum_points(),
            minimum_flight_miles=req.get_minimum_flight_miles(),
            point_multiplier=req.point_multiplier or 1.0,
            description=req.description or "",
            status="ACTIVE",
        )
        await self.repo.create_tier_rule(rule)
        return self._map_tier_rule(rule)

    async def update_tier_rule(
        self, rule_id_str: str, req: TierRuleUpdateRequest
    ) -> TierRuleResponseData:
        try:
            r_id = int(rule_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid rule ID format: '{rule_id_str}'. Must be a positive integer.",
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

    async def update_tier_rule_status(
        self, rule_id_str: str, req: TierRuleStatusUpdateRequest
    ) -> TierRuleResponseData:
        try:
            r_id = int(rule_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid rule ID format: '{rule_id_str}'. Must be a positive integer.",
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

    async def delete_tier_rule(self, rule_id_str: str) -> None:
        try:
            r_id = int(rule_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid rule ID format: '{rule_id_str}'. Must be a positive integer.",
                status_code=400,
            )
        rule = await self.repo.get_tier_rule_by_id(r_id)
        if not rule:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Tier rule {rule_id_str} not found.",
                status_code=404,
            )
        rule.deleted_at = datetime.now(timezone.utc)
        rule.status = "INACTIVE"
        await self.repo.update_tier_rule(rule)

import json
from typing import List, Tuple, Optional
from uuid import UUID
from fastapi import HTTPException, status
from app.repositories.postgres.loyalty_member_repository import LoyaltyMemberRepository
from app.repositories.postgres.tier_rule_repository import TierRuleRepository
from app.repositories.postgres.voucher_repository import VoucherRepository
from app.repositories.mongo.loyalty_history_repository import LoyaltyHistoryRepository
from app.models.postgres_models import (
    LoyaltyMember,
    LoyaltyTierEnum,
    Voucher,
    VoucherMember,
    VoucherStatusEnum,
)
from app.schemas.loyalty import AdjustmentTypeEnum, LoyaltyAdjustmentRequest

WELCOME_VOUCHER_CODE = "WELCOME10"


class LoyaltyService:
    def __init__(
        self,
        member_repo: LoyaltyMemberRepository,
        tier_rule_repo: TierRuleRepository,
        voucher_repo: VoucherRepository,
        history_repo: LoyaltyHistoryRepository
    ):
        self.member_repo = member_repo
        self.tier_rule_repo = tier_rule_repo
        self.voucher_repo = voucher_repo
        self.history_repo = history_repo

    async def _grant_welcome_voucher_for_new_member(self, user_id: UUID) -> None:
        from datetime import datetime, timezone

        welcome_voucher = await self.voucher_repo.get_by_code(WELCOME_VOUCHER_CODE)
        if not welcome_voucher:
            return
        expires_at = welcome_voucher.expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at <= datetime.now(timezone.utc):
            return
        await self.voucher_repo.grant_welcome_voucher_if_missing(user_id, welcome_voucher)

    async def get_or_create_member(self, user_id: UUID) -> LoyaltyMember:
        member = await self.member_repo.get_by_user_id(user_id)
        if not member:
            member = await self.member_repo.create(user_id)
            await self._grant_welcome_voucher_for_new_member(user_id)
            await self.member_repo.session.commit()
        return member

    async def get_or_create_member_for_update(self, user_id: UUID) -> LoyaltyMember:
        member = await self.member_repo.get_by_user_id_for_update(user_id)
        if not member:
            member = await self.member_repo.create(user_id)
            await self._grant_welcome_voucher_for_new_member(user_id)
            member = await self.member_repo.get_by_user_id_for_update(user_id)
        return member

    async def get_member_by_user_id(self, user_id: UUID) -> LoyaltyMember:
        member = await self.member_repo.get_by_user_id(user_id)
        if not member:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Loyalty member for user {user_id} not found."
            )
        return member

    async def get_history(self, user_id: UUID, page: int = 1, limit: int = 20) -> Tuple[List[dict], int]:
        return await self.history_repo.get_history_by_user(user_id, page, limit)

    async def _evaluate_and_update_tier(self, member: LoyaltyMember) -> None:
        """
        Tự động tính toán lại hạng thẻ dựa trên points_balance và bảng tier_rules.
        """
        active_rules = await self.tier_rule_repo.get_all_active()
        # Sắp xếp các rule theo minimum_points giảm dần để tìm bậc cao nhất thoả mãn
        sorted_rules = sorted(active_rules, key=lambda r: r.minimum_points, reverse=True)
        
        # TODO: Fetch actual flight miles for member in future sprints (Saga/CQRS)
        current_flight_miles = getattr(member, 'flight_miles', 0)
        
        for rule in sorted_rules:
            if member.points_balance >= rule.minimum_points and current_flight_miles >= rule.minimum_flight_miles:
                member.tier = rule.tier
                break

    async def adjust_points(
        self, user_id: UUID, dto: LoyaltyAdjustmentRequest, auto_commit: bool = True
    ) -> LoyaltyMember:
        member = await self.get_or_create_member_for_update(user_id)

        if dto.type == AdjustmentTypeEnum.EARN:
            points_change = dto.points
            member.points_balance += dto.points
        elif dto.type == AdjustmentTypeEnum.REDEEM:
            if member.points_balance < dto.points:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Insufficient points. Available: {member.points_balance}, Required: {dto.points}"
                )
            points_change = -dto.points
            member.points_balance -= dto.points
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid adjustment type: {dto.type}"
            )

        # Tính toán lại tier
        await self._evaluate_and_update_tier(member)
        updated_member = await self.member_repo.update(member, auto_commit=auto_commit)

        # Ghi log append-only vào MongoDB
        if not auto_commit:
            return updated_member  # The command receipt owns the post-commit audit.
        await self.history_repo.log_transaction(
            user_id=user_id,
            transaction_type=dto.type.value,
            points_change=points_change,
            balance_after=updated_member.points_balance,
            description=dto.reason,
            booking_id=dto.reference_id,
            metadata={"reference_id": str(dto.reference_id) if dto.reference_id else None}
        )

        return updated_member

    async def record_flight(self, user_id: UUID, miles: int, seat_class: str, flight_id: str) -> LoyaltyMember:
        member = await self.get_or_create_member_for_update(user_id)
        
        earned = miles
        if seat_class and seat_class.lower() == "business":
            earned = miles * 2
            
        member.points_balance += earned
        
        # Flight miles are tracked elsewhere or will be added in future sprints
        
        await self._evaluate_and_update_tier(member)
        updated_member = await self.member_repo.update(member)

        # Log
        await self.history_repo.log_transaction(
            user_id=user_id,
            transaction_type=AdjustmentTypeEnum.EARN.value,
            points_change=earned,
            balance_after=updated_member.points_balance,
            description=f"Flight miles completed for flight {flight_id}",
            booking_id=UUID(flight_id) if flight_id and len(flight_id) == 36 else None,
            metadata={"reference_id": flight_id, "seat_class": seat_class}
        )
        return updated_member

    async def redeem_voucher(
        self, user_id: UUID, voucher_id: UUID, points_cost: Optional[int] = None
    ) -> Tuple[VoucherMember, LoyaltyMember, int]:
        from datetime import datetime, timezone

        if user_id is None:
            raise HTTPException(status_code=401, detail="Authentication required.")
        voucher = await self.voucher_repo.get_by_id(voucher_id)
        if not voucher:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Voucher not found.",
            )

        if voucher.code == WELCOME_VOUCHER_CODE or int(voucher.points_cost or 0) <= 0:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="This voucher cannot be redeemed with points.",
            )

        expires_at = voucher.expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at <= datetime.now(timezone.utc):
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Voucher has expired and cannot be redeemed.",
            )

        required_points = int(voucher.points_cost)
        member = await self.get_or_create_member_for_update(user_id)
        if member.points_balance < required_points:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Insufficient points to redeem voucher. Available: {member.points_balance}, Required: {required_points}",
            )

        # Trừ điểm loyalty theo points_cost từ bảng vouchers
        member.points_balance -= required_points
        await self._evaluate_and_update_tier(member)
        await self.member_repo.update(member, auto_commit=False)

        # Tạo bản ghi voucher riêng cho hội viên trong bảng vouchers_members
        member_voucher = VoucherMember(
            voucher_id=voucher.id,
            code=voucher.code,
            discount_type=voucher.discount_type,
            discount_value=voucher.discount_value,
            status=VoucherStatusEnum.AVAILABLE,
            expires_at=voucher.expires_at,
            owner_user_id=user_id,
        )
        created_member_voucher = await self.voucher_repo.create_member_voucher(
            member_voucher, auto_commit=False
        )

        # Commit atomically
        await self.member_repo.session.commit()
        await self.member_repo.session.refresh(member)
        await self.voucher_repo.session.refresh(created_member_voucher)

        # Ghi log audit vào MongoDB
        await self.history_repo.log_transaction(
            user_id=user_id,
            transaction_type="REDEEM_VOUCHER",
            points_change=-required_points,
            balance_after=member.points_balance,
            description=f"Redeemed voucher {voucher.code}",
            voucher_id=created_member_voucher.id,
        )

        return created_member_voucher, member, required_points


async def verify_points(session, db, repair_audit=False):
    differences, count = [], 0
    history = LoyaltyHistoryRepository(db)
    result = await LoyaltyMemberRepository(session).command_receipts()
    async for receipt in result:
        count += 1
        payload, audit = receipt.result_event.get("payload", {}), receipt.audit_payload
        if (receipt.result_event.get("eventType") != "PointsAwarded"
                or receipt.result_event.get("causationId") != str(receipt.command_id)
                or audit.get("identity") != f"award:{receipt.command_id}"
                or audit.get("transaction_type") != "EARN"
                or payload.get("points") != audit.get("points_change")
                or payload.get("balanceAfter") != audit.get("balance_after")
                or payload.get("userId") != audit.get("user_id")
                or payload.get("ticketId") != audit.get("metadata", {}).get("ticket_id")
                or payload.get("flightId") != audit.get("metadata", {}).get("flight_id")
                or receipt.operation_key != f"AWARD:{payload.get('ticketId')}"):
            differences.append({"command_id": str(receipt.command_id), "issue": "receipt_payload_mismatch"})
            continue
        if repair_audit:
            await history.log_transaction(**audit)
        stored = await history.get_by_identity(audit["identity"])
        fields = ("user_id", "transaction_type", "points_change", "balance_after", "metadata")
        if stored is None or any(stored.get(field) != audit.get(field) for field in fields):
            differences.append({"command_id": str(receipt.command_id), "issue": "missing_or_different_audit"})
    waiting = await history.pending_flight_count()
    return {"consistent": not differences, "receipts_checked": count, "differences": differences,
            "complete": not differences and waiting == 0,
            "flights_awaiting_ticket_data": waiting,
            "coverage": "award receipts and audit only; flight miles await the ticket/mileage contract"}


async def main(args):
    from app.core.database import (
        AsyncSessionLocal, postgres_engine, connect_to_mongo, close_mongo_connection, get_mongo_db,
    )

    try:
        await connect_to_mongo()
        async with AsyncSessionLocal() as session:
            report = await verify_points(session, get_mongo_db(), args.repair_audit)
        print(json.dumps(report, indent=2))
        return 0 if report["consistent"] else 1
    finally:
        await close_mongo_connection()
        await postgres_engine.dispose()


if __name__ == "__main__":
    import argparse
    import asyncio
    import sys

    parser = argparse.ArgumentParser(description="Verify award receipts against immutable MongoDB audit records")
    parser.add_argument("--repair-audit", action="store_true", help="Replay missing audit from receipts; never modify point balances")
    sys.exit(asyncio.run(main(parser.parse_args())))

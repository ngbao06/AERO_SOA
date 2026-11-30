from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_
from sqlalchemy.dialects.postgresql import insert
from typing import Optional
from uuid import UUID
from datetime import datetime, timezone
from app.models.postgres_models import LoyaltyMember, LoyaltyTierEnum, LoyaltyCommandReceipt

class LoyaltyMemberRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def command_receipts(self):
        return await self.session.stream_scalars(select(LoyaltyCommandReceipt))

    async def reserve_command_receipt(self, command_id, operation_key, request_hash):
        inserted = await self.session.execute(insert(LoyaltyCommandReceipt).values(
            command_id=command_id, operation_key=operation_key, request_hash=request_hash,
            result_event={}, audit_payload={},
        ).on_conflict_do_nothing().returning(LoyaltyCommandReceipt.command_id))
        created = inserted.scalar_one_or_none() is not None
        result = await self.session.execute(select(LoyaltyCommandReceipt).where(or_(
            LoyaltyCommandReceipt.command_id == command_id,
            LoyaltyCommandReceipt.operation_key == operation_key,
        )).order_by((LoyaltyCommandReceipt.command_id == command_id).desc()).with_for_update())
        receipt = result.scalars().first()
        if receipt is None or receipt.request_hash != request_hash:
            raise ValueError("Points command identity was reused with different data")
        if not created and not receipt.result_event:
            raise ValueError("Incomplete points command receipt requires review")
        return receipt, created

    async def get_by_user_id(self, user_id: UUID) -> Optional[LoyaltyMember]:
        stmt = (
            select(LoyaltyMember)
            .where(LoyaltyMember.user_id == user_id)
            .where(LoyaltyMember.deleted_at.is_(None))
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def get_user_ids_by_tiers(self, tiers: list[LoyaltyTierEnum]) -> list[UUID]:
        if not tiers:
            return []
        stmt = (
            select(LoyaltyMember.user_id)
            .where(LoyaltyMember.deleted_at.is_(None))
            .where(LoyaltyMember.tier.in_(tiers))
        )
        result = await self.session.execute(stmt)
        return list(result.scalars().all())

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
            points_balance=0,
            flight_miles=0,
        )
        try:
            # A savepoint preserves locks already held by the caller.
            async with self.session.begin_nested():
                self.session.add(member)
                await self.session.flush()
        except IntegrityError:
            existing = await self.get_by_user_id_for_update(user_id)
            if existing:
                return existing
            raise
        return member

    async def update(self, member: LoyaltyMember, auto_commit: bool = True) -> LoyaltyMember:
        member.updated_at = datetime.now(timezone.utc)
        if auto_commit:
            await self.session.commit()
            await self.session.refresh(member)
        else:
            await self.session.flush()
        return member

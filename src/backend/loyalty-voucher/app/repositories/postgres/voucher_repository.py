from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, and_, func, case
from sqlalchemy.dialects.postgresql import insert as pg_insert
from typing import List, Optional, Tuple
from uuid import UUID
from datetime import datetime, timezone
from app.models.postgres_models import Voucher, VoucherMember, VoucherStatusEnum


class VoucherRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    # ===================== VOUCHERS CATALOG (table: vouchers) =====================

    async def get_by_id(self, voucher_id: UUID) -> Optional[Voucher]:
        stmt = (
            select(Voucher)
            .where(Voucher.id == voucher_id)
            .where(Voucher.deleted_at.is_(None))
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def get_by_id_for_update(self, voucher_id: UUID) -> Optional[Voucher]:
        stmt = (
            select(Voucher)
            .where(Voucher.id == voucher_id)
            .where(Voucher.deleted_at.is_(None))
            .with_for_update()
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def get_by_code(self, code: str) -> Optional[Voucher]:
        stmt = (
            select(Voucher)
            .where(Voucher.code == code)
            .where(Voucher.deleted_at.is_(None))
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def get_catalog_vouchers(
        self, page: int = 1, limit: int = 20, include_expired: bool = False
    ) -> Tuple[List[Voucher], int]:
        now = datetime.now(timezone.utc)
        conditions = [Voucher.deleted_at.is_(None)]
        if not include_expired:
            conditions.append(Voucher.expires_at > now)

        count_stmt = select(func.count(Voucher.id)).where(and_(*conditions))
        total_res = await self.session.execute(count_stmt)
        total = total_res.scalar_one()

        query_stmt = (
            select(Voucher)
            .where(and_(*conditions))
            .order_by(Voucher.created_at.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
        result = await self.session.execute(query_stmt)
        return list(result.scalars().all()), total

    async def create(self, voucher: Voucher) -> Voucher:
        self.session.add(voucher)
        await self.session.commit()
        await self.session.refresh(voucher)
        return voucher

    async def bulk_create(self, vouchers: List[Voucher]) -> List[Voucher]:
        self.session.add_all(vouchers)
        await self.session.commit()
        for v in vouchers:
            await self.session.refresh(v)
        return vouchers

    async def soft_delete(self, voucher: Voucher) -> None:
        voucher.deleted_at = datetime.now(timezone.utc)
        await self.session.commit()

    # ===================== MEMBER VOUCHERS (table: vouchers_members) =====================

    async def get_member_voucher_by_id(self, member_voucher_id: UUID) -> Optional[VoucherMember]:
        stmt = (
            select(VoucherMember)
            .where(VoucherMember.id == member_voucher_id)
            .where(VoucherMember.deleted_at.is_(None))
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def get_member_voucher_by_id_for_update(self, member_voucher_id: UUID) -> Optional[VoucherMember]:
        stmt = (
            select(VoucherMember)
            .where(VoucherMember.id == member_voucher_id)
            .where(VoucherMember.deleted_at.is_(None))
            .with_for_update()
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def get_member_voucher_by_code(
        self, code: str, user_id: Optional[UUID]
    ) -> Optional[VoucherMember]:
        conditions = [
            VoucherMember.code == code,
            VoucherMember.deleted_at.is_(None),
        ]
        if user_id is not None:
            conditions.append(VoucherMember.owner_user_id == user_id)

        # Prefer AVAILABLE voucher first if a member redeemed the same code multiple times
        status_rank = case(
            (VoucherMember.status == VoucherStatusEnum.AVAILABLE, 0),
            else_=1,
        )
        stmt = (
            select(VoucherMember)
            .where(and_(*conditions))
            .order_by(status_rank, VoucherMember.expires_at.asc(), VoucherMember.created_at.desc())
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def get_member_voucher_by_code_for_update(
        self, code: str, user_id: Optional[UUID], booking_id: Optional[UUID] = None
    ) -> Optional[VoucherMember]:
        conditions = [
            VoucherMember.code == code,
            VoucherMember.deleted_at.is_(None),
        ]
        if user_id is not None:
            conditions.append(VoucherMember.owner_user_id == user_id)

        # On idempotent retries, prefer the voucher already bound to this booking first,
        # otherwise pick an AVAILABLE voucher owned by the user.
        if booking_id is not None:
            priority_rank = case(
                (VoucherMember.used_by_booking_id == booking_id, 0),
                (VoucherMember.status == VoucherStatusEnum.AVAILABLE, 1),
                else_=2,
            )
        else:
            priority_rank = case(
                (VoucherMember.status == VoucherStatusEnum.AVAILABLE, 0),
                else_=1,
            )

        stmt = (
            select(VoucherMember)
            .where(and_(*conditions))
            .order_by(priority_rank, VoucherMember.expires_at.asc(), VoucherMember.created_at.desc())
            .with_for_update()
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def get_member_vouchers_for_user(
        self,
        user_id: UUID,
        page: int = 1,
        limit: int = 20,
        status: Optional[VoucherStatusEnum] = None,
    ) -> Tuple[List[VoucherMember], int]:
        conditions = [
            VoucherMember.deleted_at.is_(None),
            VoucherMember.owner_user_id == user_id,
        ]
        if status is not None:
            conditions.append(VoucherMember.status == status)

        count_stmt = select(func.count(VoucherMember.id)).where(and_(*conditions))
        total_res = await self.session.execute(count_stmt)
        total = total_res.scalar_one()

        query_stmt = (
            select(VoucherMember)
            .where(and_(*conditions))
            .order_by(VoucherMember.created_at.desc())
            .offset((page - 1) * limit)
            .limit(limit)
        )
        result = await self.session.execute(query_stmt)
        return list(result.scalars().all()), total

    async def create_member_voucher(
        self, member_voucher: VoucherMember, auto_commit: bool = True
    ) -> VoucherMember:
        self.session.add(member_voucher)
        if auto_commit:
            await self.session.commit()
            await self.session.refresh(member_voucher)
        else:
            await self.session.flush()
        return member_voucher

    async def grant_welcome_voucher_if_missing(
        self, user_id: UUID, welcome_voucher: Voucher
    ) -> Optional[UUID]:
        """Grant exactly one WELCOME10 voucher to a member (guarded by partial unique index)."""
        now = datetime.now(timezone.utc)
        stmt = (
            pg_insert(VoucherMember)
            .values(
                voucher_id=welcome_voucher.id,
                code=welcome_voucher.code,
                discount_type=welcome_voucher.discount_type,
                discount_value=welcome_voucher.discount_value,
                status=VoucherStatusEnum.AVAILABLE,
                expires_at=welcome_voucher.expires_at,
                owner_user_id=user_id,
                created_at=now,
                updated_at=now,
            )
            .on_conflict_do_nothing()
            .returning(VoucherMember.id)
        )
        result = await self.session.execute(stmt)
        return result.scalar_one_or_none()

    async def update_member_voucher(
        self, member_voucher: VoucherMember, auto_commit: bool = True
    ) -> VoucherMember:
        member_voucher.updated_at = datetime.now(timezone.utc)
        if auto_commit:
            await self.session.commit()
            await self.session.refresh(member_voucher)
        else:
            await self.session.flush()
        return member_voucher

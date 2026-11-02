from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_, and_, func
from typing import List, Optional, Tuple
from uuid import UUID
from datetime import datetime, timezone
from app.models.postgres_models import Voucher, VoucherStatusEnum

class VoucherRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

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

    async def get_by_code_for_update(self, code: str) -> Optional[Voucher]:
        stmt = (
            select(Voucher)
            .where(Voucher.code == code)
            .where(Voucher.deleted_at.is_(None))
            .with_for_update()
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def get_available_vouchers_for_user(
        self, user_id: Optional[UUID], page: int = 1, limit: int = 20
    ) -> Tuple[List[Voucher], int]:
        now = datetime.now(timezone.utc)
        # Vouchers either public (owner_user_id IS NULL) or owned by the user
        conditions = [
            Voucher.deleted_at.is_(None),
            Voucher.status == VoucherStatusEnum.AVAILABLE,
            Voucher.expires_at > now,
        ]
        if user_id:
            conditions.append(or_(Voucher.owner_user_id.is_(None), Voucher.owner_user_id == user_id))
        else:
            conditions.append(Voucher.owner_user_id.is_(None))

        # Count total
        count_stmt = select(func.count(Voucher.id)).where(and_(*conditions))
        total_res = await self.session.execute(count_stmt)
        total = total_res.scalar_one()

        # Query items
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

    async def update(self, voucher: Voucher, auto_commit: bool = True) -> Voucher:
        voucher.updated_at = datetime.now(timezone.utc)
        if auto_commit:
            await self.session.commit()
            await self.session.refresh(voucher)
        else:
            await self.session.flush()
        return voucher

    async def soft_delete(self, voucher: Voucher) -> None:
        voucher.deleted_at = datetime.now(timezone.utc)
        await self.session.commit()

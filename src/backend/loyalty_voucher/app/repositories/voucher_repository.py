import uuid
from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.loyalty_voucher.app.models.voucher import VoucherModel


class VoucherRepository:
    def __init__(self, db: Optional[AsyncSession] = None):
        self.db = db

    async def get_by_code(self, code: str) -> Optional[VoucherModel]:
        if not self.db:
            return None
        stmt = select(VoucherModel).where(
            VoucherModel.code == code,
            VoucherModel.deleted_at.is_(None),
        )
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def get_by_code_for_update(self, code: str) -> Optional[VoucherModel]:
        if not self.db:
            return None
        stmt = (
            select(VoucherModel)
            .where(
                VoucherModel.code == code,
                VoucherModel.deleted_at.is_(None),
            )
            .with_for_update()
        )
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def get_by_id(self, voucher_id: uuid.UUID) -> Optional[VoucherModel]:
        if not self.db:
            return None
        stmt = select(VoucherModel).where(
            VoucherModel.id == voucher_id,
            VoucherModel.deleted_at.is_(None),
        )
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def get_by_id_for_update(self, voucher_id: uuid.UUID) -> Optional[VoucherModel]:
        if not self.db:
            return None
        stmt = (
            select(VoucherModel)
            .where(
                VoucherModel.id == voucher_id,
                VoucherModel.deleted_at.is_(None),
            )
            .with_for_update()
        )
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def get_by_booking_id(self, booking_id: uuid.UUID) -> Optional[VoucherModel]:
        if not self.db:
            return None
        stmt = select(VoucherModel).where(
            VoucherModel.used_by_booking_id == booking_id,
            VoucherModel.deleted_at.is_(None),
        )
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def list_vouchers(
        self,
        owner_user_id: Optional[uuid.UUID] = None,
        status: Optional[str] = None,
    ) -> List[VoucherModel]:
        if not self.db:
            return []
        stmt = select(VoucherModel).where(VoucherModel.deleted_at.is_(None))
        if owner_user_id:
            stmt = stmt.where(VoucherModel.owner_user_id == owner_user_id)
        if status:
            stmt = stmt.where(VoucherModel.status == status)
        result = await self.db.execute(stmt)
        return list(result.scalars().all())

    async def create_voucher(self, voucher: VoucherModel) -> VoucherModel:
        if not self.db:
            return voucher
        self.db.add(voucher)
        await self.db.flush()
        await self.db.refresh(voucher)
        return voucher

    async def update_voucher(self, voucher: VoucherModel) -> VoucherModel:
        if not self.db:
            return voucher
        voucher.updated_at = datetime.now(timezone.utc)
        await self.db.flush()
        await self.db.refresh(voucher)
        return voucher

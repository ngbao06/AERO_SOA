from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.payment.app.models.payment import (
    PaymentModel,
    PaymentTransactionModel,
    RefundModel,
)


class PaymentRepository:
    def __init__(self, db: Optional[AsyncSession] = None):
        self.db = db

    async def create_payment(self, payment: PaymentModel) -> PaymentModel:
        if not self.db:
            return payment
        self.db.add(payment)
        await self.db.flush()
        return payment

    async def get_by_id(self, payment_id: int) -> Optional[PaymentModel]:
        if not self.db:
            return None
        stmt = select(PaymentModel).where(
            PaymentModel.id == payment_id,
            PaymentModel.deleted_at.is_(None),
        )
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def get_by_id_for_update(self, payment_id: int) -> Optional[PaymentModel]:
        if not self.db:
            return None
        stmt = (
            select(PaymentModel)
            .where(
                PaymentModel.id == payment_id,
                PaymentModel.deleted_at.is_(None),
            )
            .with_for_update()
        )
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def get_by_booking_id(self, booking_id: int) -> Optional[PaymentModel]:
        if not self.db:
            return None
        stmt = (
            select(PaymentModel)
            .where(
                PaymentModel.booking_id == booking_id,
                PaymentModel.deleted_at.is_(None),
            )
            .order_by(desc(PaymentModel.created_at))
        )
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def get_by_idempotency_key(self, idempotency_key: str) -> Optional[PaymentModel]:
        if not self.db:
            return None
        stmt = select(PaymentModel).where(
            PaymentModel.idempotency_key == idempotency_key,
            PaymentModel.deleted_at.is_(None),
        )
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def update_payment(self, payment: PaymentModel) -> PaymentModel:
        if not self.db:
            return payment
        payment.updated_at = datetime.now(timezone.utc)
        await self.db.flush()
        return payment

    async def create_transaction(self, tx: PaymentTransactionModel) -> PaymentTransactionModel:
        if not self.db:
            return tx
        self.db.add(tx)
        await self.db.flush()
        return tx

    async def record_transaction(self, tx: PaymentTransactionModel) -> PaymentTransactionModel:
        return await self.create_transaction(tx)

    async def get_transaction_by_payment_id(
        self, payment_id: int
    ) -> Optional[PaymentTransactionModel]:
        if not self.db:
            return None
        stmt = (
            select(PaymentTransactionModel)
            .where(PaymentTransactionModel.payment_id == payment_id)
            .order_by(desc(PaymentTransactionModel.created_at))
        )
        result = await self.db.execute(stmt)
        return result.scalars().first()

    async def create_refund(self, refund: RefundModel) -> RefundModel:
        if not self.db:
            return refund
        self.db.add(refund)
        await self.db.flush()
        return refund

    async def get_refund_by_payment_id(self, payment_id: int) -> Optional[RefundModel]:
        if not self.db:
            return None
        stmt = select(RefundModel).where(
            RefundModel.payment_id == payment_id,
            RefundModel.deleted_at.is_(None),
        )
        result = await self.db.execute(stmt)
        return result.scalars().first()

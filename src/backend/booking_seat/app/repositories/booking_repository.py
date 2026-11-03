import uuid
from datetime import datetime, timezone
from typing import List, Optional, Tuple

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.booking_seat.app.models.booking import BookingModel
from src.backend.booking_seat.app.models.ticket import TicketModel


class BookingRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def create_booking(self, booking: BookingModel) -> BookingModel:
        self.session.add(booking)
        await self.session.flush()
        await self.session.refresh(booking)
        return booking

    async def get_by_id(self, booking_id: uuid.UUID) -> Optional[BookingModel]:
        stmt = select(BookingModel).where(
            BookingModel.id == booking_id,
            BookingModel.deleted_at.is_(None),
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def get_by_saga_id(self, saga_id: uuid.UUID) -> Optional[BookingModel]:
        stmt = select(BookingModel).where(
            BookingModel.saga_id == saga_id,
            BookingModel.deleted_at.is_(None),
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def list_bookings(
        self,
        user_id: Optional[uuid.UUID] = None,
        flight_id: Optional[uuid.UUID] = None,
        status: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> Tuple[List[BookingModel], int]:
        stmt = select(BookingModel).where(BookingModel.deleted_at.is_(None))
        if user_id:
            stmt = stmt.where(BookingModel.user_id == user_id)
        if flight_id:
            stmt = stmt.where(BookingModel.flight_id == flight_id)
        if status:
            stmt = stmt.where(BookingModel.status == status)

        stmt = stmt.order_by(desc(BookingModel.created_at))
        result = await self.session.execute(stmt)
        all_results = list(result.scalars().all())
        total = len(all_results)
        start = (page - 1) * page_size
        return all_results[start : start + page_size], total

    async def update_status(self, booking_id: uuid.UUID, status: str) -> Optional[BookingModel]:
        booking = await self.get_by_id(booking_id)
        if booking:
            booking.status = status
            booking.updated_at = datetime.now(timezone.utc)
            await self.session.flush()
            await self.session.refresh(booking)
        return booking

    async def get_tickets_by_booking_id(self, booking_id: uuid.UUID) -> List[TicketModel]:
        stmt = select(TicketModel).where(
            TicketModel.booking_id == booking_id,
            TicketModel.deleted_at.is_(None),
        )
        result = await self.session.execute(stmt)
        return list(result.scalars().all())

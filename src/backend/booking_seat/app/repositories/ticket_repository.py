import uuid
from datetime import datetime, timezone
from typing import List, Optional, Tuple

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.booking_seat.app.models.ticket import TicketModel


class TicketRepository:
    def __init__(self, session: AsyncSession):
        self.session = session

    async def create_ticket(self, ticket: TicketModel) -> TicketModel:
        self.session.add(ticket)
        await self.session.flush()
        await self.session.refresh(ticket)
        return ticket

    async def get_by_id(self, ticket_id: uuid.UUID) -> Optional[TicketModel]:
        stmt = select(TicketModel).where(
            TicketModel.id == ticket_id,
            TicketModel.deleted_at.is_(None),
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def get_by_pnr(self, pnr_code: str) -> Optional[TicketModel]:
        stmt = select(TicketModel).where(
            TicketModel.pnr_code == pnr_code,
            TicketModel.deleted_at.is_(None),
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def get_active_by_seat_id(self, seat_id: uuid.UUID) -> Optional[TicketModel]:
        stmt = select(TicketModel).where(
            TicketModel.seat_id == seat_id,
            TicketModel.deleted_at.is_(None),
            TicketModel.status != "VOIDED",
        )
        result = await self.session.execute(stmt)
        return result.scalars().first()

    async def list_tickets(
        self,
        booking_id: Optional[uuid.UUID] = None,
        flight_id: Optional[uuid.UUID] = None,
        status: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> Tuple[List[TicketModel], int]:
        stmt = select(TicketModel).where(TicketModel.deleted_at.is_(None))
        if booking_id:
            stmt = stmt.where(TicketModel.booking_id == booking_id)
        if status:
            stmt = stmt.where(TicketModel.status == status)

        stmt = stmt.order_by(desc(TicketModel.created_at))
        result = await self.session.execute(stmt)
        all_results = list(result.scalars().all())
        total = len(all_results)
        start = (page - 1) * page_size
        return all_results[start : start + page_size], total

    async def update_ticket(self, ticket: TicketModel) -> TicketModel:
        ticket.updated_at = datetime.now(timezone.utc)
        await self.session.flush()
        await self.session.refresh(ticket)
        return ticket

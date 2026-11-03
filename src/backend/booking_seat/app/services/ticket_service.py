import uuid
from datetime import datetime, timezone
from typing import List, Optional, Tuple

from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.booking_seat.app.repositories.booking_repository import BookingRepository
from src.backend.booking_seat.app.repositories.seat_repository import SeatRepository
from src.backend.booking_seat.app.repositories.ticket_repository import TicketRepository
from src.backend.booking_seat.app.schemas.ticket import (
    PnrTicketData,
    TicketDetailResponseData,
    TicketUpgradedData,
    TicketUsedData,
    TicketVerifiedData,
    TicketVerifyRequest,
)
from src.backend.shared.exceptions.base import AppException, ErrorCode


class TicketService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.ticket_repo = TicketRepository(session)
        self.booking_repo = BookingRepository(session)
        self.seat_repo = SeatRepository(session)

    async def list_tickets(
        self,
        booking_id_str: Optional[str] = None,
        flight_id_str: Optional[str] = None,
        status_filter: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> Tuple[List[TicketDetailResponseData], int]:
        b_id = uuid.UUID(booking_id_str) if booking_id_str else None
        f_id = uuid.UUID(flight_id_str) if flight_id_str else None

        tickets, total = await self.ticket_repo.list_tickets(
            booking_id=b_id,
            flight_id=f_id,
            status=status_filter,
            page=page,
            page_size=page_size,
        )

        results = []
        for t in tickets:
            results.append(
                TicketDetailResponseData(
                    ticketId=str(t.id),
                    ticketNumber=f"TK{str(t.id)[:8].upper()}",
                    bookingId=str(t.booking_id),
                    passengerName=t.passenger_full_name,
                    flightId=str(f_id or uuid.uuid4()),
                    seatNumber="12A",
                    cabinClass=t.cabin_class,
                    status=t.status,
                    qrCode=f"QR-{t.pnr_code}-{t.id}",
                )
            )
        return results, total

    async def get_ticket_by_id(self, ticket_id_str: str) -> TicketDetailResponseData:
        t_id = uuid.UUID(ticket_id_str)
        ticket = await self.ticket_repo.get_by_id(t_id)

        if not ticket:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Ticket {ticket_id_str} not found.",
                status_code=404,
            )

        return TicketDetailResponseData(
            ticketId=str(ticket.id),
            ticketNumber=f"TK{str(ticket.id)[:8].upper()}",
            bookingId=str(ticket.booking_id),
            passengerName=ticket.passenger_full_name,
            flightId=str(ticket.seat_id),
            seatNumber="12A",
            cabinClass=ticket.cabin_class,
            status=ticket.status,
            qrCode=f"QR-{ticket.pnr_code}-{ticket.id}",
        )

    async def get_ticket_by_pnr(self, pnr_code: str) -> PnrTicketData:
        ticket = await self.ticket_repo.get_by_pnr(pnr_code)
        if not ticket:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Ticket with PNR {pnr_code} not found.",
                status_code=404,
            )

        return PnrTicketData(
            ticketId=str(ticket.id),
            pnrCode=ticket.pnr_code,
            flightId=str(ticket.booking_id),
            passenger={"fullName": ticket.passenger_full_name, "idCard": ticket.passenger_identity_document},
            cabinClass=ticket.cabin_class,
            seatNumber="12A",
            status=ticket.status,
        )

    async def verify_ticket(self, req: TicketVerifyRequest) -> TicketVerifiedData:
        ticket = await self.ticket_repo.get_by_pnr(req.pnr_code)
        if not ticket:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Ticket with PNR {req.pnr_code} not found.",
                status_code=404,
            )

        return TicketVerifiedData(
            valid=True,
            ticketId=str(ticket.id),
            pnrCode=ticket.pnr_code,
            ticketStatus=ticket.status,
            passengerName=ticket.passenger_full_name,
            cabinClass=ticket.cabin_class,
            loyaltyTier="SILVER",
        )

    async def upgrade_ticket(
        self,
        ticket_id_str: str,
        target_cabin_class: str = "BUSINESS",
        new_seat_number: Optional[str] = None,
        reason: str = "VIP Member Upgrade",
    ) -> TicketUpgradedData:
        t_id = uuid.UUID(ticket_id_str)
        ticket = await self.ticket_repo.get_by_id(t_id)
        if not ticket:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Ticket {ticket_id_str} not found.",
                status_code=404,
            )

        old_seat = "12A"
        new_seat = new_seat_number or "01A"

        ticket.cabin_class = target_cabin_class
        await self.ticket_repo.update_ticket(ticket)

        return TicketUpgradedData(
            ticketId=ticket_id_str,
            oldSeatNumber=old_seat,
            seatNumber=new_seat,
            cabinClass=target_cabin_class,
            status="UPGRADED",
        )

    async def use_ticket(self, ticket_id_str: str) -> TicketUsedData:
        t_id = uuid.UUID(ticket_id_str)
        ticket = await self.ticket_repo.get_by_id(t_id)
        if not ticket:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Ticket {ticket_id_str} not found.",
                status_code=404,
            )

        used_at = datetime.now(timezone.utc)
        ticket.status = "USED"
        ticket.used_at = used_at
        await self.ticket_repo.update_ticket(ticket)

        return TicketUsedData(
            ticketId=ticket_id_str,
            status="USED",
            usedAt=used_at.isoformat(),
        )

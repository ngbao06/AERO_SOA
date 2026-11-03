from fastapi import APIRouter

from src.backend.booking_seat.app.schemas.ticket import (
    GateCheckinResponseData,
    GateUpgradeRequest,
    GateUpgradeResponseData,
    TicketDetailResponseData,
)
from src.backend.shared.envelopes.response import ResponseEnvelope

router = APIRouter(prefix="/tickets", tags=["Tickets & Gate"])


@router.get("/{ticket_id}", response_model=ResponseEnvelope[TicketDetailResponseData])
async def get_ticket(ticket_id: str):
    data = TicketDetailResponseData(
        ticketId=ticket_id,
        ticketNumber="TK7382910",
        bookingId="book_new_987654",
        passengerName="Nguyen Van A",
        flightId="flig_sample_123",
        seatNumber="12A",
        cabinClass="ECONOMY",
        status="ISSUED",
        qrCode="data:image/png;base64,mockQRCodeData",
    )
    return ResponseEnvelope.ok(data=data)


@router.post("/{ticket_id}/gate-checkin", response_model=ResponseEnvelope[GateCheckinResponseData])
async def gate_checkin(ticket_id: str):
    data = GateCheckinResponseData(
        ticketId=ticket_id,
        status="CHECKED_IN",
        gateName="Gate 4",
        boardedAt="2026-10-24T07:30:00Z",
    )
    return ResponseEnvelope.ok(data=data)


@router.post("/{ticket_id}/gate-upgrade", response_model=ResponseEnvelope[GateUpgradeResponseData])
async def gate_upgrade(ticket_id: str, req: GateUpgradeRequest):
    data = GateUpgradeResponseData(
        ticketId=ticket_id,
        oldCabinClass="ECONOMY",
        newCabinClass=req.target_cabin_class,
        newSeatNumber="1A",
        status="UPGRADED",
    )
    return ResponseEnvelope.ok(data=data)

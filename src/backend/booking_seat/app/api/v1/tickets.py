from typing import List, Optional

from fastapi import APIRouter, Depends, Path, Query
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.booking_seat.app.core.database import get_db_session
from src.backend.booking_seat.app.schemas.ticket import (
    GateUpgradeRequest,
    PnrTicketData,
    TicketDetailResponseData,
    TicketUpgradedData,
    TicketUsedData,
    TicketVerifiedData,
    TicketVerifyRequest,
)
from src.backend.booking_seat.app.services.ticket_service import TicketService
from src.backend.shared.envelopes.response import PaginationMeta, ResponseEnvelope
from src.backend.shared.public_id import (
    BookingId,
    FlightId,
    TicketId,
    public_id_path,
    public_id_query,
)

router = APIRouter(prefix="/tickets", tags=["Tickets & Gate"])


@router.get("", response_model=ResponseEnvelope[List[TicketDetailResponseData]])
async def list_tickets(
    booking_id: Optional[BookingId] = public_id_query("BKG", "bookingId"),
    flight_id: Optional[FlightId] = public_id_query("FLT", "flightId"),
    status_filter: Optional[str] = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100, alias="pageSize"),
    db: AsyncSession = Depends(get_db_session),
):
    service = TicketService(db)
    items, total = await service.list_tickets(
        booking_id_str=booking_id,
        flight_id_str=flight_id,
        status_filter=status_filter,
        page=page,
        page_size=page_size,
    )
    pagination = PaginationMeta(page=page, limit=page_size, total=total)
    return ResponseEnvelope.success_response(data=items, pagination=pagination)


@router.get("/pnr/{pnrCode}", response_model=ResponseEnvelope[PnrTicketData])
async def get_ticket_by_pnr(
    pnr_code: str = Path(..., alias="pnrCode"),
    db: AsyncSession = Depends(get_db_session),
):
    service = TicketService(db)
    data = await service.get_ticket_by_pnr(pnr_code)
    return ResponseEnvelope.success_response(data=data)


@router.post("/verify", response_model=ResponseEnvelope[TicketVerifiedData])
async def verify_ticket(
    req: TicketVerifyRequest,
    db: AsyncSession = Depends(get_db_session),
):
    service = TicketService(db)
    data = await service.verify_ticket(req)
    return ResponseEnvelope.success_response(data=data)


@router.get("/{ticketId}", response_model=ResponseEnvelope[TicketDetailResponseData])
async def get_ticket(
    ticket_id: TicketId = public_id_path("TKT", "ticketId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = TicketService(db)
    data = await service.get_ticket_by_id(ticket_id)
    return ResponseEnvelope.success_response(data=data)


@router.post("/{ticketId}/upgrade", response_model=ResponseEnvelope[TicketUpgradedData])
async def upgrade_ticket(
    ticket_id: TicketId = public_id_path("TKT", "ticketId"),
    req: Optional[GateUpgradeRequest] = None,
    db: AsyncSession = Depends(get_db_session),
):
    service = TicketService(db)
    target_class = req.target_cabin_class if req and req.target_cabin_class else "BUSINESS"
    new_seat = req.new_seat_number if req else None
    reason = req.reason if req and req.reason else "VIP Member Upgrade"
    data = await service.upgrade_ticket(
        ticket_id_str=ticket_id,
        target_cabin_class=target_class,
        new_seat_number=new_seat,
        reason=reason,
    )
    return ResponseEnvelope.success_response(data=data)


@router.post("/{ticketId}/use", response_model=ResponseEnvelope[TicketUsedData])
async def use_ticket(
    ticket_id: TicketId = public_id_path("TKT", "ticketId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = TicketService(db)
    data = await service.use_ticket(ticket_id)
    return ResponseEnvelope.success_response(data=data)

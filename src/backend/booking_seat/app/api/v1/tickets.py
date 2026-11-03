from typing import List, Optional

from fastapi import APIRouter, Path, Query

from src.backend.booking_seat.app.schemas.ticket import (
    GateUpgradeRequest,
    PnrTicketData,
    TicketDetailResponseData,
    TicketUpgradedData,
    TicketUsedData,
    TicketVerifiedData,
    TicketVerifyRequest,
)
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions import NotImplementedException

router = APIRouter(prefix="/tickets", tags=["Tickets & Gate"])


@router.get("", response_model=ResponseEnvelope[List[TicketDetailResponseData]])
async def list_tickets(
    booking_id: Optional[str] = Query(None, alias="bookingId"),
    flight_id: Optional[str] = Query(None, alias="flightId"),
    status_filter: Optional[str] = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100, alias="pageSize"),
):
    raise NotImplementedException("Ticket list query is not implemented yet in Sprint 2.")


@router.get("/pnr/{pnrCode}", response_model=ResponseEnvelope[PnrTicketData])
async def get_ticket_by_pnr(pnr_code: str = Path(..., alias="pnrCode")):
    raise NotImplementedException("PNR ticket lookup is not implemented yet in Sprint 2.")


@router.post("/verify", response_model=ResponseEnvelope[TicketVerifiedData])
async def verify_ticket(req: TicketVerifyRequest):
    raise NotImplementedException("Ticket verification not implemented yet in Sprint 2.")


@router.get("/{ticketId}", response_model=ResponseEnvelope[TicketDetailResponseData])
async def get_ticket(ticket_id: str = Path(..., alias="ticketId")):
    raise NotImplementedException("Ticket details lookup not implemented yet in Sprint 2.")


@router.post("/{ticketId}/upgrade", response_model=ResponseEnvelope[TicketUpgradedData])
async def upgrade_ticket(
    ticket_id: str = Path(..., alias="ticketId"),
    req: Optional[GateUpgradeRequest] = None,
):
    raise NotImplementedException("Gate ticket upgrade not implemented yet in Sprint 2.")


@router.post("/{ticketId}/use", response_model=ResponseEnvelope[TicketUsedData])
async def use_ticket(ticket_id: str = Path(..., alias="ticketId")):
    raise NotImplementedException("Gate ticket boarding use not implemented yet in Sprint 2.")

from typing import List, Optional

from fastapi import APIRouter, Path, Query, status

from src.backend.booking_seat.app.schemas.booking import (
    BookingCancelRequest,
    BookingCancelResponseData,
    BookingCreateRequest,
    BookingCreateResponseData,
    BookingDetailResponseData,
    BookingInitiatedData,
    BookingInitiateRequest,
    BookingStatusData,
)
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions import NotImplementedException

router = APIRouter(prefix="/bookings", tags=["Bookings"])


@router.get("", response_model=ResponseEnvelope[List[BookingDetailResponseData]])
async def list_bookings(
    user_id: Optional[str] = Query(None, alias="userId"),
    flight_id: Optional[str] = Query(None, alias="flightId"),
    status_filter: Optional[str] = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100, alias="pageSize"),
):
    raise NotImplementedException("Booking search and filtering not implemented yet in Sprint 2.")


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[BookingCreateResponseData],
)
async def create_booking(req: BookingCreateRequest):
    raise NotImplementedException(
        "Booking creation with seat locking and saga orchestration not implemented yet in Sprint 2."
    )


@router.post("/initiate", response_model=ResponseEnvelope[BookingInitiatedData])
async def initiate_booking(req: BookingInitiateRequest):
    raise NotImplementedException("Saga orchestration for initiate_booking not implemented yet in Sprint 2.")


@router.get("/{bookingId}", response_model=ResponseEnvelope[BookingDetailResponseData])
async def get_booking_detail(booking_id: str = Path(..., alias="bookingId")):
    raise NotImplementedException("Booking lookup not implemented yet in Sprint 2.")


@router.post("/{bookingId}/cancel", response_model=ResponseEnvelope[BookingCancelResponseData])
async def cancel_booking(
    booking_id: str = Path(..., alias="bookingId"),
    req: Optional[BookingCancelRequest] = None,
):
    raise NotImplementedException("Booking cancellation not implemented yet in Sprint 2.")


@router.get("/{bookingId}/status", response_model=ResponseEnvelope[BookingStatusData])
async def get_booking_status(booking_id: str = Path(..., alias="bookingId")):
    raise NotImplementedException("Booking Saga status tracking not implemented yet in Sprint 2.")

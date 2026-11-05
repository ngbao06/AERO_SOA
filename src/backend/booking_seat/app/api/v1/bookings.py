from typing import List, Optional

from fastapi import APIRouter, Depends, Header, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.booking_seat.app.core.database import get_db_session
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
from src.backend.booking_seat.app.services.booking_service import BookingService
from src.backend.shared.envelopes.response import PaginationMeta, ResponseEnvelope
from src.backend.shared.public_id import (
    BookingId,
    FlightId,
    UserId,
    public_id_path,
    public_id_query,
)

router = APIRouter(prefix="/bookings", tags=["Bookings"])


@router.get("", response_model=ResponseEnvelope[List[BookingDetailResponseData]])
async def list_bookings(
    user_id: Optional[UserId] = public_id_query("USR", "userId"),
    flight_id: Optional[FlightId] = public_id_query("FLT", "flightId"),
    status_filter: Optional[str] = Query(None, alias="status"),
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100, alias="pageSize"),
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    x_user_role: Optional[str] = Header(None, alias="X-User-Role"),
    db: AsyncSession = Depends(get_db_session),
):
    service = BookingService(db)
    items, total = await service.list_bookings(
        user_id_str=user_id,
        flight_id_str=flight_id,
        status_filter=status_filter,
        page=page,
        page_size=page_size,
        client_user_id=x_user_id,
        client_role=x_user_role,
    )
    pagination = PaginationMeta(page=page, limit=page_size, total=total)
    return ResponseEnvelope.success_response(data=items, pagination=pagination)


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[BookingCreateResponseData],
)
async def create_booking(
    req: BookingCreateRequest,
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    db: AsyncSession = Depends(get_db_session),
):
    service = BookingService(db)
    data = await service.create_booking(req, user_id=x_user_id)
    return ResponseEnvelope.success_response(data=data)


@router.post("/initiate", response_model=ResponseEnvelope[BookingInitiatedData])
async def initiate_booking(
    req: BookingInitiateRequest,
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    db: AsyncSession = Depends(get_db_session),
):
    service = BookingService(db)
    data = await service.initiate_booking(req, user_id=x_user_id)
    return ResponseEnvelope.success_response(data=data)


@router.get("/{bookingId}", response_model=ResponseEnvelope[BookingDetailResponseData])
async def get_booking_detail(
    booking_id: BookingId = public_id_path("BKG", "bookingId"),
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    x_user_role: Optional[str] = Header(None, alias="X-User-Role"),
    db: AsyncSession = Depends(get_db_session),
):
    service = BookingService(db)
    data = await service.get_booking_detail(
        booking_id, client_user_id=x_user_id, client_role=x_user_role
    )
    return ResponseEnvelope.success_response(data=data)


@router.post("/{bookingId}/cancel", response_model=ResponseEnvelope[BookingCancelResponseData])
async def cancel_booking(
    booking_id: BookingId = public_id_path("BKG", "bookingId"),
    req: Optional[BookingCancelRequest] = None,
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    x_user_role: Optional[str] = Header(None, alias="X-User-Role"),
    db: AsyncSession = Depends(get_db_session),
):
    service = BookingService(db)
    reason = req.reason if req else ""
    data = await service.cancel_booking(
        booking_id, reason=reason, client_user_id=x_user_id, client_role=x_user_role
    )
    return ResponseEnvelope.success_response(data=data)


@router.get("/{bookingId}/status", response_model=ResponseEnvelope[BookingStatusData])
async def get_booking_status(
    booking_id: BookingId = public_id_path("BKG", "bookingId"),
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    x_user_role: Optional[str] = Header(None, alias="X-User-Role"),
    db: AsyncSession = Depends(get_db_session),
):
    service = BookingService(db)
    data = await service.get_booking_status(
        booking_id, client_user_id=x_user_id, client_role=x_user_role
    )
    return ResponseEnvelope.success_response(data=data)

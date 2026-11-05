import uuid
from typing import Optional

from fastapi import APIRouter, Depends, Header, Path
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.booking_seat.app.core.config import settings
from src.backend.booking_seat.app.core.database import get_db_session
from src.backend.booking_seat.app.repositories.booking_repository import BookingRepository
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions.base import AppException, ErrorCode

router = APIRouter(prefix="/internal", tags=["Internal"])


@router.get("/bookings/{bookingId}/price")
async def get_booking_price_internal(
    booking_id: str = Path(..., alias="bookingId"),
    x_internal_service: Optional[str] = Header(None, alias="X-Internal-Service"),
    x_internal_secret: Optional[str] = Header(None, alias="X-Internal-Secret"),
    db: AsyncSession = Depends(get_db_session),
):
    if (
        not x_internal_service
        or not x_internal_secret
        or x_internal_secret != settings.INTERNAL_SERVICE_SECRET
    ):
        raise AppException(
            code=ErrorCode.FORBIDDEN,
            message="Forbidden: Missing or invalid internal service credentials.",
            status_code=403,
        )

    try:
        b_id = uuid.UUID(booking_id)
    except (ValueError, TypeError):
        raise AppException(
            code=ErrorCode.VALIDATION_ERROR,
            message=f"Invalid booking ID '{booking_id}'. Must be a valid UUID.",
            status_code=400,
        )

    repo = BookingRepository(db)
    booking = await repo.get_by_id(b_id)
    if not booking:
        raise AppException(
            code=ErrorCode.BOOKING_NOT_FOUND,
            message=f"Booking {booking_id} not found.",
            status_code=404,
        )

    return ResponseEnvelope.ok(
        data={
            "bookingId": str(booking.id),
            "userId": str(booking.user_id),
            "totalAmount": float(booking.total_amount),
            "currency": "VND",
            "status": str(booking.status),
        }
    )

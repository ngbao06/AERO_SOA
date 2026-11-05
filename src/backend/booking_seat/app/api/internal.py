from typing import Optional

from fastapi import APIRouter, Depends, Header, Path
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.booking_seat.app.core.config import settings
from src.backend.booking_seat.app.core.database import get_db_session
from src.backend.booking_seat.app.repositories.booking_repository import BookingRepository
from src.backend.booking_seat.app.services.booking_service import BookingService
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions.base import AppException, ErrorCode

router = APIRouter(prefix="/internal", tags=["Internal"])


class PaymentCompletePayload(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    payment_id: Optional[int] = Field(None, alias="paymentId")
    status: str = Field(..., example="COMPLETED")


@router.get("/bookings/{bookingId}/price")
async def get_booking_price_internal(
    booking_id: int = Path(..., alias="bookingId", gt=0),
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

    repo = BookingRepository(db)
    booking = await repo.get_by_id(booking_id)
    if not booking:
        raise AppException(
            code=ErrorCode.BOOKING_NOT_FOUND,
            message=f"Booking {booking_id} not found.",
            status_code=404,
        )

    return ResponseEnvelope.ok(
        data={
            "bookingId": booking.id,
            "userId": booking.user_id,
            "totalAmount": float(booking.total_amount),
            "currency": "VND",
            "status": str(booking.status),
        }
    )


@router.post("/bookings/{bookingId}/payment-complete")
async def complete_booking_payment_internal(
    booking_id: int = Path(..., alias="bookingId", gt=0),
    payload: PaymentCompletePayload = ...,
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

    service = BookingService(db)
    result = await service.handle_payment_completed(
        booking_id=booking_id,
        payment_id=payload.payment_id,
        payment_status=payload.status,
    )
    return ResponseEnvelope.ok(data=result)

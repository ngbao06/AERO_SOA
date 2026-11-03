from typing import List

from fastapi import APIRouter, Header, Query, status

from src.backend.booking_seat.app.schemas.booking import (
    BookingCancelResponseData,
    BookingCreateRequest,
    BookingCreateResponseData,
    BookingDetailResponseData,
    PassengerInfoData,
)
from src.backend.shared.envelopes.response import PaginationMeta, ResponseEnvelope

router = APIRouter(prefix="/bookings", tags=["Bookings"])


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[BookingCreateResponseData],
)
async def create_booking(req: BookingCreateRequest, x_user_id: str = Header("usr_sample_123456")):
    data = BookingCreateResponseData(
        bookingId="book_new_987654",
        pnr="AERO789",
        status="PENDING_PAYMENT",
        totalAmount=1500000.0 * len(req.passengers),
        expiresAt="2026-10-24T06:05:00Z",
    )
    return ResponseEnvelope.ok(data=data)


@router.get("/my-bookings", response_model=ResponseEnvelope[List[BookingDetailResponseData]])
async def list_my_bookings(
    x_user_id: str = Header("usr_sample_123456"),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
):
    items = [
        BookingDetailResponseData(
            bookingId="book_new_987654",
            pnr="AERO789",
            userId=x_user_id,
            flightId="flig_sample_123",
            status="PENDING_PAYMENT",
            totalAmount=1500000,
            passengers=[
                PassengerInfoData(
                    fullName="Nguyen Van A",
                    idCard="079200001234",
                    seatNumber="12A",
                    ticketType="ADULT",
                )
            ],
            createdAt="2026-10-24T06:00:00Z",
            expiresAt="2026-10-24T06:05:00Z",
        )
    ]
    meta = PaginationMeta(page=page, limit=limit, total=len(items), totalPages=1)
    return ResponseEnvelope.ok(data=items, pagination=meta)


@router.get("/{booking_id}", response_model=ResponseEnvelope[BookingDetailResponseData])
async def get_booking_detail(booking_id: str, x_user_id: str = Header("usr_sample_123456")):
    data = BookingDetailResponseData(
        bookingId=booking_id,
        pnr="AERO789",
        userId=x_user_id,
        flightId="flig_sample_123",
        status="CONFIRMED",
        totalAmount=1500000,
        passengers=[
            PassengerInfoData(
                fullName="Nguyen Van A",
                idCard="079200001234",
                seatNumber="12A",
                ticketType="ADULT",
            )
        ],
        createdAt="2026-10-24T06:00:00Z",
        expiresAt="2026-10-24T06:05:00Z",
    )
    return ResponseEnvelope.ok(data=data)


@router.post("/{booking_id}/cancel", response_model=ResponseEnvelope[BookingCancelResponseData])
async def cancel_booking(booking_id: str):
    data = BookingCancelResponseData(bookingId=booking_id, status="CANCELLED")
    return ResponseEnvelope.ok(data=data)

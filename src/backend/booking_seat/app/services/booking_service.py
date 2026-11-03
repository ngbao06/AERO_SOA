import random
import string
import uuid
from datetime import datetime, timedelta, timezone
from typing import List, Optional, Tuple

from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.booking_seat.app.clients.flight_client import FlightCatalogClient
from src.backend.booking_seat.app.clients.loyalty_client import LoyaltyClient
from src.backend.booking_seat.app.models.booking import BookingModel
from src.backend.booking_seat.app.models.ticket import TicketModel
from src.backend.booking_seat.app.repositories.booking_repository import BookingRepository
from src.backend.booking_seat.app.repositories.seat_repository import SeatRepository
from src.backend.booking_seat.app.repositories.ticket_repository import TicketRepository
from src.backend.booking_seat.app.schemas.booking import (
    BookingCancelResponseData,
    BookingCreateRequest,
    BookingCreateResponseData,
    BookingDetailResponseData,
    BookingInitiatedData,
    BookingInitiateRequest,
    BookingStatusData,
    PassengerInfoData,
)
from src.backend.booking_seat.app.services.seat_service import SeatService, determine_cabin_class
from src.backend.shared.exceptions.base import AppException, ErrorCode


def generate_pnr() -> str:
    chars = "".join(random.choices(string.ascii_uppercase + string.digits, k=4))
    return f"AERO{chars}"


class BookingService:
    def __init__(self, session: AsyncSession):
        self.session = session
        self.booking_repo = BookingRepository(session)
        self.seat_repo = SeatRepository(session)
        self.ticket_repo = TicketRepository(session)
        self.flight_client = FlightCatalogClient()
        self.loyalty_client = LoyaltyClient()
        self.seat_service = SeatService(session)

    async def create_booking(
        self,
        req: BookingCreateRequest,
        user_id: Optional[str] = None,
    ) -> BookingCreateResponseData:
        if not user_id:
            raise AppException(
                code=ErrorCode.UNAUTHORIZED,
                message="User authentication is required to create a booking.",
                status_code=401,
            )

        u_id = uuid.UUID(user_id)
        f_id = uuid.UUID(req.flight_id)

        # Authoritative price lookup from Flight Catalog
        flight_data = await self.flight_client.verify_flight(req.flight_id)
        raw_economy = flight_data.get("economyPrice")
        raw_business = flight_data.get("businessPrice")
        if raw_economy is None or raw_business is None:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Flight {req.flight_id} pricing information is not available.",
                status_code=404,
            )
        economy_price = float(raw_economy)
        business_price = float(raw_business)

        # Fetch cabin layout to accurately map cabin classes for passengers
        seats_source = await self.flight_client.get_seats_source(req.flight_id)
        cabin_layout = seats_source.get("cabinLayout", {})

        subtotal = 0.0
        for p in req.passengers:
            if not p.seat_number:
                raise AppException(
                    code=ErrorCode.VALIDATION_ERROR,
                    message=f"Seat number is required for passenger {p.full_name}.",
                    status_code=400,
                )
            cabin_class = determine_cabin_class(p.seat_number, cabin_layout)
            subtotal += business_price if cabin_class == "BUSINESS" else economy_price

        # Real voucher discount calculation via Loyalty Service client
        discount = 0.0
        voucher_id_val = None
        if req.voucher_code:
            v_res = await self.loyalty_client.validate_voucher(req.voucher_code, subtotal)
            if v_res.get("isValid"):
                discount = float(v_res.get("discountApplied", 0.0))
                if v_id_str := v_res.get("voucherId"):
                    try:
                        voucher_id_val = uuid.UUID(v_id_str)
                    except (ValueError, TypeError):
                        raise AppException(
                            code=ErrorCode.VALIDATION_ERROR,
                            message=f"Invalid voucherId format returned: {v_id_str}",
                            status_code=400,
                        )

        total = max(0.0, subtotal - discount)
        pnr = generate_pnr()
        expires_at = datetime.now(timezone.utc) + timedelta(minutes=15)
        booking_id = uuid.uuid4()
        saga_id = uuid.uuid4()

        # Check seat availability in DB before booking
        for p in req.passengers:
            seat_num = p.seat_number
            seat = await self.seat_repo.get_or_create_seat(
                f_id,
                seat_num,
                cabin_class=determine_cabin_class(seat_num, cabin_layout),
            )
            if seat.status == "SOLD":
                raise AppException(
                    code=ErrorCode.SEAT_ALREADY_LOCKED,
                    message=f"Seat {seat_num} is already sold.",
                    status_code=409,
                )

        booking = BookingModel(
            id=booking_id,
            user_id=u_id,
            flight_id=f_id,
            voucher_id=voucher_id_val,
            status="PENDING_PAYMENT",
            subtotal_amount=subtotal,
            discount_amount=discount,
            total_amount=total,
            saga_id=saga_id,
            expires_at=expires_at,
        )
        await self.booking_repo.create_booking(booking)

        for p in req.passengers:
            seat_num = p.seat_number
            cabin_class = determine_cabin_class(seat_num, cabin_layout)
            seat = await self.seat_repo.get_or_create_seat(f_id, seat_num, cabin_class=cabin_class)
            ticket = TicketModel(
                booking_id=booking_id,
                seat_id=seat.id,
                pnr_code=pnr,
                status="LOCKED",
                cabin_class=cabin_class,
                passenger_full_name=p.full_name,
                passenger_identity_document=p.id_card or p.passport_number,
            )
            await self.ticket_repo.create_ticket(ticket)

        return BookingCreateResponseData(
            id=str(booking_id),
            bookingId=str(booking_id),
            userId=str(u_id),
            flightId=str(f_id),
            pnr=pnr,
            status="PENDING_PAYMENT",
            subtotalAmount=subtotal,
            discountAmount=discount,
            totalAmount=total,
            sagaId=str(saga_id),
            expiresAt=expires_at.isoformat(),
            paymentDeadline=expires_at.isoformat(),
            tickets=[],
        )

    async def initiate_booking(
        self,
        req: BookingInitiateRequest,
        user_id: Optional[str] = None,
    ) -> BookingInitiatedData:
        if not user_id:
            raise AppException(
                code=ErrorCode.UNAUTHORIZED,
                message="User authentication is required to initiate a booking.",
                status_code=401,
            )

        # 1. Lock the seats
        lock_res = await self.seat_service.lock_seats(
            req.flight_id, req.seat_numbers, user_id=user_id
        )
        lock_id = lock_res.locked_seats[0].lock_token if lock_res.locked_seats else str(uuid.uuid4())

        # 2. Create booking
        create_req = BookingCreateRequest(
            flightId=req.flight_id,
            passengers=req.passengers,
            voucherCode=req.voucher_code,
        )
        created = await self.create_booking(create_req, user_id=user_id)

        return BookingInitiatedData(
            bookingId=created.booking_id,
            pnr=created.pnr,
            status=created.status,
            totalAmount=created.total_amount,
            lockId=lock_id,
            lockedSeats=req.seat_numbers,
            expiresAt=created.expires_at,
        )

    async def get_booking_detail(self, booking_id_str: str) -> BookingDetailResponseData:
        try:
            b_id = uuid.UUID(booking_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid booking ID format: '{booking_id_str}'. Must be a valid UUID.",
                status_code=400,
            )
        booking = await self.booking_repo.get_by_id(b_id)

        if not booking:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Booking {booking_id_str} not found.",
                status_code=404,
            )

        tickets = await self.booking_repo.get_tickets_by_booking_id(booking.id)
        passengers = [
            PassengerInfoData(
                fullName=t.passenger_full_name,
                idCard=t.passenger_identity_document,
                seatNumber=t.seat.seat_number if t.seat else None,
                ticketType="ADULT",
            )
            for t in tickets
        ]
        pnr = tickets[0].pnr_code if tickets else f"AERO{str(booking.id)[:4].upper()}"

        return BookingDetailResponseData(
            bookingId=str(booking.id),
            pnr=pnr,
            userId=str(booking.user_id),
            flightId=str(booking.flight_id),
            status=booking.status,
            totalAmount=float(booking.total_amount),
            passengers=passengers,
            createdAt=booking.created_at.isoformat() if booking.created_at else None,
            expiresAt=booking.expires_at.isoformat() if booking.expires_at else None,
        )

    async def list_bookings(
        self,
        user_id_str: Optional[str] = None,
        flight_id_str: Optional[str] = None,
        status_filter: Optional[str] = None,
        page: int = 1,
        page_size: int = 20,
    ) -> Tuple[List[BookingDetailResponseData], int]:
        u_id = uuid.UUID(user_id_str) if user_id_str else None
        f_id = uuid.UUID(flight_id_str) if flight_id_str else None

        bookings, total = await self.booking_repo.list_bookings(
            user_id=u_id,
            flight_id=f_id,
            status=status_filter,
            page=page,
            page_size=page_size,
        )

        results = []
        for b in bookings:
            tickets = await self.booking_repo.get_tickets_by_booking_id(b.id)
            passengers = [
                PassengerInfoData(
                    fullName=t.passenger_full_name,
                    idCard=t.passenger_identity_document,
                    seatNumber=t.seat.seat_number if t.seat else None,
                )
                for t in tickets
            ]
            pnr = tickets[0].pnr_code if tickets else f"AERO{str(b.id)[:4].upper()}"
            results.append(
                BookingDetailResponseData(
                    bookingId=str(b.id),
                    pnr=pnr,
                    userId=str(b.user_id),
                    flightId=str(b.flight_id),
                    status=b.status,
                    totalAmount=float(b.total_amount),
                    passengers=passengers,
                    createdAt=b.created_at.isoformat() if b.created_at else None,
                    expiresAt=b.expires_at.isoformat() if b.expires_at else None,
                )
            )
        return results, total

    async def cancel_booking(self, booking_id_str: str, reason: str = "") -> BookingCancelResponseData:
        try:
            b_id = uuid.UUID(booking_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid booking ID format: '{booking_id_str}'. Must be a valid UUID.",
                status_code=400,
            )
        booking = await self.booking_repo.update_status(b_id, "CANCELLED")

        if not booking:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Booking {booking_id_str} not found.",
                status_code=404,
            )

        return BookingCancelResponseData(
            bookingId=str(booking.id),
            status="CANCELLED",
        )

    async def get_booking_status(self, booking_id_str: str) -> BookingStatusData:
        try:
            b_id = uuid.UUID(booking_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid booking ID format: '{booking_id_str}'. Must be a valid UUID.",
                status_code=400,
            )
        booking = await self.booking_repo.get_by_id(b_id)

        if not booking:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Booking {booking_id_str} not found.",
                status_code=404,
            )

        saga_status = "COMPLETED" if booking.status == "CONFIRMED" else "IN_PROGRESS"
        if booking.status in ("CANCELLED", "PAYMENT_FAILED", "EXPIRED"):
            saga_status = "COMPENSATED"

        return BookingStatusData(
            bookingId=str(booking.id),
            bookingStatus=booking.status,
            sagaId=str(booking.saga_id),
            sagaStatus=saga_status,
            currentStep="PAYMENT" if booking.status == "PENDING_PAYMENT" else "DONE",
            expiresAt=booking.expires_at.isoformat() if booking.expires_at else None,
        )

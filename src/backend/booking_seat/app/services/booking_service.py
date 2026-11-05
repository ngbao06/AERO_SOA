import json
import random
import string
from datetime import datetime, timedelta, timezone
from typing import List, Optional, Tuple

from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.booking_seat.app.clients.flight_client import FlightCatalogClient
from src.backend.booking_seat.app.clients.loyalty_client import LoyaltyClient
from src.backend.booking_seat.app.clients.notification_client import NotificationClient
from src.backend.booking_seat.app.core.redis_lock import get_redis_client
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
from src.backend.shared.public_id import generate_saga_id


def generate_pnr() -> str:
    chars = "".join(random.choices(string.ascii_uppercase + string.digits, k=4))
    return f"AERO{chars}"


class BookingService:
    def __init__(self, session: Optional[AsyncSession] = None, db: Optional[AsyncSession] = None):
        sess = session or db
        if sess is None:
            raise ValueError("AsyncSession must be provided to BookingService")
        self.session = sess
        self.booking_repo = BookingRepository(sess)
        self.seat_repo = SeatRepository(sess)
        self.ticket_repo = TicketRepository(sess)
        self.flight_client = FlightCatalogClient()
        self.loyalty_client = LoyaltyClient()
        self.notification_client = NotificationClient()
        self.seat_service = SeatService(sess)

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

        u_id = int(user_id)
        f_id = int(req.flight_id)

        # 1. Strictly verify valid and active seat lock token
        lock_id = req.seat_lock_id or (req.lock_tokens[0] if req.lock_tokens else None)
        if not lock_id:
            raise AppException(
                code=ErrorCode.SEAT_LOCK_REQUIRED,
                message="A valid seatLockId is required to create a booking.",
                status_code=400,
            )

        r = get_redis_client()
        lock_raw = await r.get(f"lock_info:{lock_id}")
        if not lock_raw:
            raise AppException(
                code=ErrorCode.SEAT_LOCK_EXPIRED,
                message="Seat lock has expired or is invalid. Please select and lock seats again.",
                status_code=400,
            )

        lock_data = json.loads(lock_raw) if isinstance(lock_raw, str) else lock_raw
        if lock_data.get("userId") and str(lock_data.get("userId")) != str(user_id):
            raise AppException(
                code=ErrorCode.FORBIDDEN,
                message="Seat lock does not belong to the current authenticated passenger.",
                status_code=403,
            )

        if lock_data.get("flightId") and str(lock_data.get("flightId")) != str(req.flight_id):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message="Seat lock flight ID does not match booking flight ID.",
                status_code=400,
            )

        locked_seats = set(lock_data.get("seatNumbers", []))
        req_seats = {p.seat_number for p in req.passengers if p.seat_number}
        if not req_seats.issubset(locked_seats):
            missing = req_seats - locked_seats
            raise AppException(
                code=ErrorCode.SEAT_LOCK_REQUIRED,
                message=f"Seats {list(missing)} were not locked under seatLockId {lock_id}.",
                status_code=400,
            )

        # Authoritative price lookup from Flight Catalog
        flight_data = await self.flight_client.verify_flight(req.flight_id)
        raw_flight_status = flight_data.get("status")
        if not raw_flight_status:
            raise AppException(
                code=ErrorCode.UPSTREAM_UNAVAILABLE,
                message="Flight Catalog response is missing required field 'status'.",
                status_code=502,
            )
        flight_status = str(raw_flight_status).upper()
        if flight_status not in ("SCHEDULED", "DELAYED"):
            raise AppException(
                code=ErrorCode.CONFLICT,
                message=f"Cannot book flight {req.flight_id} with status {flight_status}. Only SCHEDULED or DELAYED flights can be booked.",
                status_code=409,
            )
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
                        voucher_id_val = int(v_id_str)
                    except (ValueError, TypeError):
                        raise AppException(
                            code=ErrorCode.VALIDATION_ERROR,
                            message=f"Invalid voucherId format returned: {v_id_str}",
                            status_code=400,
                        )

        total = max(0.0, subtotal - discount)
        pnr = generate_pnr()
        expires_at = datetime.now(timezone.utc) + timedelta(minutes=5)
        saga_id = generate_saga_id()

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
        booking = await self.booking_repo.create_booking(booking)
        booking_id = booking.id

        for p in req.passengers:
            seat_num = p.seat_number
            cabin_class = determine_cabin_class(seat_num, cabin_layout)
            seat = await self.seat_repo.get_or_create_seat(f_id, seat_num, cabin_class=cabin_class)

            existing_ticket = await self.ticket_repo.get_active_by_seat_id(seat.id)
            if existing_ticket and hasattr(existing_ticket, "booking_id"):
                prev_booking = await self.booking_repo.get_by_id(existing_ticket.booking_id)
                now_utc = datetime.now(timezone.utc)
                if (
                    not prev_booking
                    or prev_booking.status in ("CANCELLED", "EXPIRED", "PAYMENT_FAILED")
                    or (
                        prev_booking.expires_at
                        and prev_booking.expires_at < now_utc
                        and prev_booking.status == "PENDING_PAYMENT"
                    )
                ):
                    existing_ticket.status = "VOIDED"
                    await self.ticket_repo.update_ticket(existing_ticket)
                else:
                    raise AppException(
                        code=ErrorCode.CONFLICT,
                        message=f"Seat {seat_num} is already reserved by another booking.",
                        status_code=409,
                    )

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

        # Apply voucher in Loyalty Service if voucherCode was supplied
        if req.voucher_code:
            try:
                await self.loyalty_client.apply_voucher(
                    voucher_code=req.voucher_code,
                    booking_id=str(booking_id),
                    user_id=str(u_id),
                    amount=subtotal,
                )
            except Exception:
                # Rollback local booking on voucher application failure
                await self.booking_repo.update_status(booking_id, "CANCELLED")
                for p in req.passengers:
                    seat = await self.seat_repo.get_by_flight_and_number(f_id, p.seat_number)
                    if seat:
                        t = await self.ticket_repo.get_active_by_seat_id(seat.id)
                        if t and t.booking_id == booking_id:
                            t.status = "VOIDED"
                            await self.ticket_repo.update_ticket(t)
                raise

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
        if not lock_res or not lock_res.locked_seats or not lock_res.locked_seats[0].lock_token:
            raise AppException(
                code=ErrorCode.SEAT_ALREADY_LOCKED,
                message="Unable to acquire seat lock for requested seats.",
                status_code=409,
            )
        lock_id = lock_res.locked_seats[0].lock_token

        # 2. Create booking
        create_req = BookingCreateRequest(
            flightId=req.flight_id,
            seatLockId=lock_id,
            passengers=req.passengers,
            voucherCode=req.voucher_code,
        )
        try:
            created = await self.create_booking(create_req, user_id=user_id)
        except Exception:
            await self.seat_service.release_lock_by_id(lock_id, user_id=user_id)
            raise

        b_id = str(getattr(created, "booking_id", None) or getattr(created, "id", ""))
        b_pnr = getattr(created, "pnr", "")
        b_status = getattr(created, "status", "PENDING_PAYMENT")
        b_amount = float(
            getattr(created, "total_amount", 0.0) or getattr(created, "totalAmount", 0.0)
        )
        b_exp = getattr(created, "expires_at", None) or getattr(created, "payment_deadline", None)

        return BookingInitiatedData(
            bookingId=b_id,
            pnr=b_pnr,
            status=b_status,
            totalAmount=b_amount,
            lockId=lock_id,
            lockedSeats=req.seat_numbers,
            expiresAt=b_exp,
        )

    async def get_booking_detail(
        self,
        booking_id_str: str,
        client_user_id: Optional[str] = None,
        client_role: Optional[str] = None,
    ) -> BookingDetailResponseData:
        try:
            b_id = int(booking_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid booking ID format: '{booking_id_str}'. Must be a positive integer.",
                status_code=400,
            )
        booking = await self.booking_repo.get_by_id(b_id)

        if not booking:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Booking {booking_id_str} not found.",
                status_code=404,
            )

        # Ownership authorization: passenger can only view their own booking
        if client_role != "ADMIN":
            if not client_user_id:
                raise AppException(
                    code=ErrorCode.UNAUTHORIZED,
                    message="Authentication required. Missing user identity header.",
                    status_code=401,
                )
            if str(booking.user_id) != str(client_user_id):
                raise AppException(
                    code=ErrorCode.FORBIDDEN,
                    message="Access forbidden. You do not own this booking.",
                    status_code=403,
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
            id=str(booking.id),
            bookingId=str(booking.id),
            pnr=pnr,
            userId=str(booking.user_id),
            flightId=str(booking.flight_id),
            status=booking.status,
            subtotalAmount=float(booking.subtotal_amount) if booking.subtotal_amount is not None else float(booking.total_amount),
            discountAmount=float(booking.discount_amount) if booking.discount_amount is not None else 0.0,
            totalAmount=float(booking.total_amount),
            sagaId=str(booking.saga_id) if booking.saga_id else None,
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
        client_user_id: Optional[str] = None,
        client_role: Optional[str] = None,
    ) -> Tuple[List[BookingDetailResponseData], int]:
        # Enforce passenger can only see their own bookings; admin can filter by query user_id
        effective_user_id = user_id_str
        if client_role != "ADMIN":
            if not client_user_id:
                raise AppException(
                    code=ErrorCode.UNAUTHORIZED,
                    message="Authentication required. Missing user identity header.",
                    status_code=401,
                )
            effective_user_id = client_user_id

        u_id = int(effective_user_id) if effective_user_id else None
        f_id = int(flight_id_str) if flight_id_str else None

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
                    id=str(b.id),
                    bookingId=str(b.id),
                    pnr=pnr,
                    userId=str(b.user_id),
                    flightId=str(b.flight_id),
                    status=b.status,
                    subtotalAmount=float(b.subtotal_amount) if b.subtotal_amount is not None else float(b.total_amount),
                    discountAmount=float(b.discount_amount) if b.discount_amount is not None else 0.0,
                    totalAmount=float(b.total_amount),
                    sagaId=str(b.saga_id) if b.saga_id else None,
                    passengers=passengers,
                    createdAt=b.created_at.isoformat() if b.created_at else None,
                    expiresAt=b.expires_at.isoformat() if b.expires_at else None,
                )
            )
        return results, total

    async def cancel_booking(
        self,
        booking_id_str: str,
        reason: str = "",
        client_user_id: Optional[str] = None,
        client_role: Optional[str] = None,
    ) -> BookingCancelResponseData:
        try:
            b_id = int(booking_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid booking ID format: '{booking_id_str}'. Must be a positive integer.",
                status_code=400,
            )
        booking = await self.booking_repo.get_by_id(b_id)
        if not booking:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Booking {booking_id_str} not found.",
                status_code=404,
            )

        # Ownership authorization: passenger can only cancel their own booking
        if client_role != "ADMIN":
            if not client_user_id:
                raise AppException(
                    code=ErrorCode.UNAUTHORIZED,
                    message="Authentication required. Missing user identity header.",
                    status_code=401,
                )
            if str(booking.user_id) != str(client_user_id):
                raise AppException(
                    code=ErrorCode.FORBIDDEN,
                    message="Access forbidden. You do not own this booking.",
                    status_code=403,
                )

        updated_booking = await self.booking_repo.update_status(b_id, "CANCELLED")
        tickets = await self.booking_repo.get_tickets_by_booking_id(b_id)
        redis_client = get_redis_client()
        for t in tickets:
            t.status = "VOIDED"
            await self.ticket_repo.update_ticket(t)
            if t.seat_id:
                seat = await self.seat_repo.get_by_id(t.seat_id)
                if seat:
                    seat.status = "AVAILABLE"
                    seat.locked_until = None
                    seat.lock_token = None
                    await self.seat_repo.update_seat(seat)
                    if redis_client:
                        try:
                            await redis_client.delete(f"seat_lock:{booking.flight_id}:{seat.seat_number}")
                        except Exception:
                            pass
        if booking.voucher_id:
            try:
                await self.loyalty_client.restore_voucher(booking.voucher_id, booking.id)
            except Exception:
                pass
        await self.session.commit()

        return BookingCancelResponseData(
            bookingId=str(updated_booking.id),
            status="CANCELLED",
        )

    async def handle_payment_completed(
        self,
        booking_id: int,
        payment_id: Optional[int],
        payment_status: str,
    ) -> dict:
        booking = await self.booking_repo.get_by_id(booking_id)
        if not booking:
            raise AppException(
                code=ErrorCode.BOOKING_NOT_FOUND,
                message=f"Booking {booking_id} not found.",
                status_code=404,
            )

        status_upper = (payment_status or "").upper()
        tickets = await self.booking_repo.get_tickets_by_booking_id(booking.id)
        redis_client = get_redis_client()

        if status_upper == "COMPLETED":
            booking.status = "CONFIRMED"
            now = datetime.now(timezone.utc)
            for t in tickets:
                t.status = "ISSUED"
                t.issued_at = now
                await self.ticket_repo.update_ticket(t)
                if t.seat_id:
                    seat = await self.seat_repo.get_by_id(t.seat_id)
                    if seat:
                        seat.status = "SOLD"
                        seat.locked_until = None
                        seat.lock_token = None
                        await self.seat_repo.update_seat(seat)
                        if redis_client:
                            try:
                                await redis_client.delete(f"seat_lock:{booking.flight_id}:{seat.seat_number}")
                            except Exception:
                                pass
            await self.session.commit()

            # Trigger E-ticket email via notification client
            flight_info = {}
            try:
                flight_info = await self.flight_client.get_flight(booking.flight_id) or {}
            except Exception:
                pass

            pnr = tickets[0].pnr_code if tickets else f"AERO{str(booking.id)[:4].upper()}"
            passenger_name = tickets[0].passenger_full_name if tickets else "Valued Passenger"
            seat_number = tickets[0].seat.seat_number if (tickets and getattr(tickets[0], "seat", None)) else "12A"
            flight_number = flight_info.get("flightNumber") or flight_info.get("flight_number") or f"VN{booking.flight_id:03d}"
            origin = flight_info.get("departureAirportId") or "SGN"
            destination = flight_info.get("arrivalAirportId") or "HAN"
            departure_time = flight_info.get("departureTime") or (now + timedelta(days=2)).isoformat()

            try:
                to_email = f"passenger{booking.user_id or 1}@aero.test"
                await self.notification_client.send_ticket_notification(
                    to_email=to_email,
                    passenger_name=passenger_name,
                    pnr=pnr,
                    flight_number=str(flight_number),
                    origin=str(origin),
                    destination=str(destination),
                    departure_time=str(departure_time),
                    seat_number=str(seat_number),
                    event_id=f"evt_pay_{payment_id or booking.id}",
                    user_id=booking.user_id or 1,
                )
            except Exception as e:
                import logging
                logging.getLogger("uvicorn.error").warning("Failed to queue ticket notification: %s", e)

            return {
                "bookingId": booking.id,
                "status": "CONFIRMED",
                "paymentId": payment_id,
            }
        else:
            booking.status = "PAYMENT_FAILED"
            for t in tickets:
                t.status = "VOIDED"
                await self.ticket_repo.update_ticket(t)
                if t.seat_id:
                    seat = await self.seat_repo.get_by_id(t.seat_id)
                    if seat:
                        seat.status = "AVAILABLE"
                        seat.locked_until = None
                        seat.lock_token = None
                        await self.seat_repo.update_seat(seat)
                        if redis_client:
                            try:
                                await redis_client.delete(f"seat_lock:{booking.flight_id}:{seat.seat_number}")
                            except Exception:
                                pass
            if booking.voucher_id:
                try:
                    await self.loyalty_client.restore_voucher(booking.voucher_id, booking.id)
                except Exception:
                    pass
            await self.session.commit()
            return {
                "bookingId": booking.id,
                "status": "PAYMENT_FAILED",
                "paymentId": payment_id,
            }

    async def get_booking_status(
        self,
        booking_id_str: str,
        client_user_id: Optional[str] = None,
        client_role: Optional[str] = None,
    ) -> BookingStatusData:
        try:
            b_id = int(booking_id_str)
        except (ValueError, TypeError):
            raise AppException(
                code=ErrorCode.VALIDATION_ERROR,
                message=f"Invalid booking ID format: '{booking_id_str}'. Must be a positive integer.",
                status_code=400,
            )
        booking = await self.booking_repo.get_by_id(b_id)

        if not booking:
            raise AppException(
                code=ErrorCode.NOT_FOUND,
                message=f"Booking {booking_id_str} not found.",
                status_code=404,
            )

        # Ownership authorization: passenger can only view status of their own booking
        if client_role != "ADMIN":
            if not client_user_id:
                raise AppException(
                    code=ErrorCode.UNAUTHORIZED,
                    message="Authentication required. Missing user identity header.",
                    status_code=401,
                )
            if str(booking.user_id) != str(client_user_id):
                raise AppException(
                    code=ErrorCode.FORBIDDEN,
                    message="Access forbidden. You do not own this booking.",
                    status_code=403,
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

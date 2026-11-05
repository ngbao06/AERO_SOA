from typing import Any, List, Optional

from pydantic import BaseModel, ConfigDict, Field

from src.backend.shared.public_id import BookingId, FlightId, UserId


class PassengerInfoData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    full_name: str = Field(..., alias="fullName", example="Nguyen Van A")
    id_card: Optional[str] = Field(None, alias="idCard", example="079200001234")
    identity_document: Optional[str] = Field(None, alias="identityDocument")
    passport_number: Optional[str] = Field(None, alias="passportNumber")
    seat_number: Optional[str] = Field(None, alias="seatNumber", example="12A")
    ticket_type: Optional[str] = Field("ADULT", alias="ticketType", example="ADULT")


class BookingCreateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    flight_id: FlightId = Field(..., alias="flightId")
    seat_lock_id: Optional[str] = Field(None, alias="seatLockId")
    passengers: List[PassengerInfoData] = Field(..., min_length=1)
    lock_tokens: Optional[List[str]] = Field(None, alias="lockTokens")
    voucher_code: Optional[str] = Field(None, alias="voucherCode")


class BookingCreateResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: BookingId = Field(..., alias="id")
    booking_id: BookingId = Field(..., alias="bookingId")
    user_id: Optional[UserId] = Field(None, alias="userId")
    flight_id: Optional[FlightId] = Field(None, alias="flightId")
    pnr: str = Field(..., example="AERO789")
    status: str = Field(..., example="PENDING_PAYMENT")
    subtotal_amount: float = Field(0.0, alias="subtotalAmount")
    discount_amount: float = Field(0.0, alias="discountAmount")
    total_amount: float = Field(..., alias="totalAmount", example=1500000)
    saga_id: Optional[str] = Field(None, alias="sagaId")
    expires_at: Optional[str] = Field(None, alias="expiresAt")
    payment_deadline: Optional[str] = Field(None, alias="paymentDeadline")
    tickets: List[Any] = Field(default_factory=list)


class BookingDetailResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: Optional[BookingId] = Field(None, alias="id")
    booking_id: BookingId = Field(..., alias="bookingId")
    pnr: str
    user_id: Optional[UserId] = Field(None, alias="userId")
    flight_id: FlightId = Field(..., alias="flightId")
    status: str
    subtotal_amount: Optional[float] = Field(None, alias="subtotalAmount")
    discount_amount: Optional[float] = Field(None, alias="discountAmount")
    total_amount: float = Field(..., alias="totalAmount")
    saga_id: Optional[str] = Field(None, alias="sagaId")
    passengers: List[PassengerInfoData]
    created_at: Optional[str] = Field(None, alias="createdAt")
    expires_at: Optional[str] = Field(None, alias="expiresAt")


class BookingCancelRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    reason: str = Field("Passenger requested cancellation")


class BookingCancelResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    booking_id: BookingId = Field(..., alias="bookingId")
    status: str = Field(..., example="CANCELLED")


class BookingInitiateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    flight_id: FlightId = Field(..., alias="flightId")
    seat_numbers: List[str] = Field(..., alias="seatNumbers")
    passengers: List[PassengerInfoData]
    voucher_code: Optional[str] = Field(None, alias="voucherCode")


class BookingInitiatedData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    booking_id: BookingId = Field(..., alias="bookingId")
    pnr: str
    status: str
    total_amount: float = Field(..., alias="totalAmount")
    lock_id: Optional[str] = Field(None, alias="lockId")
    locked_seats: Optional[List[str]] = Field(None, alias="lockedSeats")
    expires_at: Optional[str] = Field(None, alias="expiresAt")


class BookingStatusData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    booking_id: BookingId = Field(..., alias="bookingId")
    booking_status: str = Field(..., alias="bookingStatus")
    saga_id: str = Field(..., alias="sagaId")
    saga_status: str = Field(..., alias="sagaStatus")
    current_step: str = Field(..., alias="currentStep")
    expires_at: Optional[str] = Field(None, alias="expiresAt")

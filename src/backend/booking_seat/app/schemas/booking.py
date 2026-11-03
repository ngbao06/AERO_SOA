from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field


class PassengerInfoData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    full_name: str = Field(..., alias="fullName", example="Nguyen Van A")
    id_card: str = Field(..., alias="idCard", example="079200001234")
    seat_number: str = Field(..., alias="seatNumber", example="12A")
    ticket_type: str = Field("ADULT", alias="ticketType", example="ADULT")


class BookingCreateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    flight_id: str = Field(..., alias="flightId")
    passengers: List[PassengerInfoData] = Field(..., min_length=1)
    lock_tokens: List[str] = Field(..., alias="lockTokens", min_length=1)
    voucher_code: Optional[str] = Field(None, alias="voucherCode")


class BookingCreateResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    booking_id: str = Field(..., alias="bookingId")
    pnr: str = Field(..., example="AERO789")
    status: str = Field(..., example="PENDING_PAYMENT")
    total_amount: float = Field(..., alias="totalAmount", example=1500000)
    expires_at: str = Field(..., alias="expiresAt")


class BookingDetailResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    booking_id: str = Field(..., alias="bookingId")
    pnr: str
    user_id: str = Field(..., alias="userId")
    flight_id: str = Field(..., alias="flightId")
    status: str
    total_amount: float = Field(..., alias="totalAmount")
    passengers: List[PassengerInfoData]
    created_at: str = Field(..., alias="createdAt")
    expires_at: str = Field(..., alias="expiresAt")


class BookingCancelResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    booking_id: str = Field(..., alias="bookingId")
    status: str = Field(..., example="CANCELLED")

from typing import Any, Dict, Optional

from pydantic import BaseModel, ConfigDict, Field

from src.backend.shared.public_id import BookingId, FlightId, TicketId


class TicketDetailResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    ticket_id: TicketId = Field(..., alias="ticketId")
    ticket_number: Optional[str] = Field(None, alias="ticketNumber", example="TK7382910")
    booking_id: Optional[BookingId] = Field(None, alias="bookingId")
    passenger_name: Optional[str] = Field(None, alias="passengerName")
    flight_id: FlightId = Field(..., alias="flightId")
    seat_number: str = Field(..., alias="seatNumber")
    cabin_class: str = Field(..., alias="cabinClass")
    status: str = Field(..., example="ISSUED")  # ISSUED, CHECKED_IN, BOARDED, CANCELLED
    qr_code: Optional[str] = Field(None, alias="qrCode")


class PnrTicketData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    ticket_id: TicketId = Field(..., alias="ticketId")
    pnr_code: str = Field(..., alias="pnrCode")
    flight_id: FlightId = Field(..., alias="flightId")
    passenger: Dict[str, Any]
    cabin_class: str = Field(..., alias="cabinClass")
    seat_number: str = Field(..., alias="seatNumber")
    status: str


class TicketVerifyRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    pnr_code: str = Field(..., alias="pnrCode")
    qr_code: str = Field(..., alias="qrCode")
    flight_id: FlightId = Field(..., alias="flightId")


class TicketVerifiedData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    valid: bool = True
    ticket_id: TicketId = Field(..., alias="ticketId")
    pnr_code: str = Field(..., alias="pnrCode")
    ticket_status: str = Field(..., alias="ticketStatus")
    passenger_name: str = Field(..., alias="passengerName")
    cabin_class: str = Field(..., alias="cabinClass")
    loyalty_tier: Optional[str] = Field(None, alias="loyaltyTier")


class GateUpgradeRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    target_cabin_class: Optional[str] = Field("BUSINESS", alias="targetCabinClass")
    new_seat_number: Optional[str] = Field(None, alias="newSeatNumber")
    reason: Optional[str] = Field("VIP Member Upgrade", example="VIP Member Upgrade")


class TicketUpgradedData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    ticket_id: TicketId = Field(..., alias="ticketId")
    old_seat_number: str = Field(..., alias="oldSeatNumber")
    seat_number: str = Field(..., alias="seatNumber")
    cabin_class: str = Field(..., alias="cabinClass")
    status: str = Field("UPGRADED", example="UPGRADED")


class TicketUsedData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    ticket_id: TicketId = Field(..., alias="ticketId")
    status: str = Field("USED", example="USED")
    used_at: str = Field(..., alias="usedAt")


class GateCheckinResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    ticket_id: TicketId = Field(..., alias="ticketId")
    status: str = Field(..., example="CHECKED_IN")
    gate_name: str = Field(..., alias="gateName", example="Gate 4")
    boarded_at: str = Field(..., alias="boardedAt")

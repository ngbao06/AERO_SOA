from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class TicketDetailResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    ticket_id: str = Field(..., alias="ticketId")
    ticket_number: str = Field(..., alias="ticketNumber", example="TK7382910")
    booking_id: str = Field(..., alias="bookingId")
    passenger_name: str = Field(..., alias="passengerName")
    flight_id: str = Field(..., alias="flightId")
    seat_number: str = Field(..., alias="seatNumber")
    cabin_class: str = Field(..., alias="cabinClass")
    status: str = Field(..., example="ISSUED")  # ISSUED, CHECKED_IN, BOARDED, CANCELLED
    qr_code: Optional[str] = Field(None, alias="qrCode")


class GateCheckinResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    ticket_id: str = Field(..., alias="ticketId")
    status: str = Field(..., example="CHECKED_IN")
    gate_name: str = Field(..., alias="gateName", example="Gate 4")
    boarded_at: str = Field(..., alias="boardedAt")


class GateUpgradeRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    target_cabin_class: str = Field("BUSINESS", alias="targetCabinClass")
    reason: Optional[str] = Field("VIP Member Upgrade", example="VIP Member Upgrade")


class GateUpgradeResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    ticket_id: str = Field(..., alias="ticketId")
    old_cabin_class: str = Field(..., alias="oldCabinClass")
    new_cabin_class: str = Field(..., alias="newCabinClass")
    new_seat_number: str = Field(..., alias="newSeatNumber")
    status: str = Field(..., example="UPGRADED")

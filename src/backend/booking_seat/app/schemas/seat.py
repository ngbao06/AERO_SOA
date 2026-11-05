from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field

from src.backend.shared.public_id import FlightId, SeatId


class SeatItemData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: Optional[SeatId] = None
    seat_number: str = Field(..., alias="seatNumber", example="12A")
    cabin_class: str = Field(..., alias="cabinClass", example="ECONOMY")
    status: str = Field(..., example="AVAILABLE")  # AVAILABLE, LOCKED, SOLD
    price: float = Field(..., example=1500000)
    temporarily_locked: bool = Field(default=False, alias="temporarilyLocked")


class SeatMapResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    flight_id: FlightId = Field(..., alias="flightId")
    total_seats: int = Field(..., alias="totalSeats")
    seats: List[SeatItemData] = Field(default_factory=list)
    items: List[SeatItemData] = Field(default_factory=list)
    cabin_layout: Optional[Dict[str, Any]] = Field(None, alias="cabinLayout")


class SeatLockRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    flight_id: FlightId = Field(..., alias="flightId")
    seat_numbers: List[str] = Field(..., alias="seatNumbers", min_length=1, example=["12A"])
    session_id: Optional[str] = Field(None, alias="sessionId")


class LockedSeatInfo(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    seat_number: str = Field(..., alias="seatNumber")
    lock_token: str = Field(..., alias="lockToken")
    expires_at: str = Field(..., alias="expiresAt")


class SeatLockResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    lock_id: str = Field(..., alias="lockId")
    flight_id: FlightId = Field(..., alias="flightId")
    seat_numbers: List[str] = Field(..., alias="seatNumbers")
    expires_at: str = Field(..., alias="expiresAt")
    locked_seats: Optional[List[LockedSeatInfo]] = Field(None, alias="lockedSeats")
    ttl_seconds: int = Field(default=300, alias="ttlSeconds")


class SeatReleaseRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    flight_id: FlightId = Field(..., alias="flightId")
    seat_number: str = Field(..., alias="seatNumber")
    lock_token: str = Field(..., alias="lockToken")

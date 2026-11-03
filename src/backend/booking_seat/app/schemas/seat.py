from typing import List

from pydantic import BaseModel, ConfigDict, Field


class SeatItemData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    seat_number: str = Field(..., alias="seatNumber", example="12A")
    cabin_class: str = Field(..., alias="cabinClass", example="ECONOMY")
    status: str = Field(..., example="AVAILABLE")  # AVAILABLE, LOCKED, SOLD
    price: float = Field(..., example=1500000)


class SeatMapResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    flight_id: str = Field(..., alias="flightId")
    total_seats: int = Field(..., alias="totalSeats")
    seats: List[SeatItemData]


class SeatLockRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    flight_id: str = Field(..., alias="flightId")
    seat_numbers: List[str] = Field(..., alias="seatNumbers", min_length=1, example=["12A"])


class LockedSeatInfo(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    seat_number: str = Field(..., alias="seatNumber")
    lock_token: str = Field(..., alias="lockToken")
    expires_at: str = Field(..., alias="expiresAt")


class SeatLockResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    flight_id: str = Field(..., alias="flightId")
    locked_seats: List[LockedSeatInfo] = Field(..., alias="lockedSeats")
    ttl_seconds: int = Field(default=300, alias="ttlSeconds")


class SeatReleaseRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    flight_id: str = Field(..., alias="flightId")
    seat_number: str = Field(..., alias="seatNumber")
    lock_token: str = Field(..., alias="lockToken")

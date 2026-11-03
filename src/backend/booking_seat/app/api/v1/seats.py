from fastapi import APIRouter, Path
from pydantic import BaseModel, ConfigDict, Field

from src.backend.booking_seat.app.schemas.seat import (
    SeatLockResponseData,
    SeatMapResponseData,
)
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions import NotImplementedException

router = APIRouter(tags=["Seats"])


class LockSeatsPayload(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    flight_id: str = Field(..., alias="flightId")
    seat_numbers: list[str] = Field(..., alias="seatNumbers")


@router.get("/flights/{flightId}/seats", response_model=ResponseEnvelope[SeatMapResponseData])
async def get_flight_seats(flight_id: str = Path(..., alias="flightId")):
    raise NotImplementedException("Seat map retrieval is not implemented yet in Sprint 2.")


@router.post("/seats/locks", response_model=ResponseEnvelope[SeatLockResponseData])
async def create_seat_locks(req: LockSeatsPayload):
    raise NotImplementedException("Distributed seat locking with Redis TTL is not implemented yet in Sprint 2.")


@router.delete("/seats/locks/{lockId}", response_model=ResponseEnvelope[dict])
async def delete_seat_lock(lock_id: str = Path(..., alias="lockId")):
    raise NotImplementedException("Releasing seat locks is not implemented yet in Sprint 2.")

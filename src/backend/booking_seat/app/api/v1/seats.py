import uuid
from typing import Optional

from fastapi import APIRouter, Depends, Header, Path, Response, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.booking_seat.app.core.database import get_db_session
from src.backend.booking_seat.app.schemas.seat import (
    SeatLockResponseData,
    SeatMapResponseData,
)
from src.backend.booking_seat.app.services.seat_service import SeatService
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.public_id import FlightId, public_id_path

router = APIRouter(tags=["Seats"])


class LockSeatsPayload(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    flight_id: FlightId = Field(..., alias="flightId")
    seat_numbers: list[str] = Field(..., alias="seatNumbers")
    session_id: Optional[str] = Field(default_factory=lambda: str(uuid.uuid4()), alias="sessionId")


@router.get("/flights/{flightId}/seats", response_model=ResponseEnvelope[SeatMapResponseData])
async def get_flight_seats(
    flight_id: FlightId = public_id_path("FLT", "flightId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = SeatService(db)
    data = await service.get_flight_seats(flight_id)
    return ResponseEnvelope.success_response(data=data)


@router.post("/seats/locks", response_model=ResponseEnvelope[SeatLockResponseData], status_code=201)
async def create_seat_locks(
    req: LockSeatsPayload,
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    db: AsyncSession = Depends(get_db_session),
):
    service = SeatService(db)
    data = await service.lock_seats(req.flight_id, req.seat_numbers, user_id=x_user_id)
    return ResponseEnvelope.success_response(data=data)


@router.delete("/seats/locks/{lockId}", status_code=204)
async def delete_seat_lock(
    lock_id: str = Path(..., alias="lockId"),
    x_user_id: Optional[str] = Header(None, alias="X-User-Id"),
    db: AsyncSession = Depends(get_db_session),
):
    service = SeatService(db)
    await service.release_lock_by_id(lock_id, user_id=x_user_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)

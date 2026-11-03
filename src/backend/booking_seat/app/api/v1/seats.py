from fastapi import APIRouter

from src.backend.booking_seat.app.schemas.seat import (
    LockedSeatInfo,
    SeatItemData,
    SeatLockRequest,
    SeatLockResponseData,
    SeatMapResponseData,
    SeatReleaseRequest,
)
from src.backend.shared.envelopes.response import ResponseEnvelope

router = APIRouter(prefix="/seats", tags=["Seats"])


@router.get("/map/{flight_id}", response_model=ResponseEnvelope[SeatMapResponseData])
async def get_seat_map(flight_id: str):
    seats = [
        SeatItemData(seatNumber="1A", cabinClass="BUSINESS", status="AVAILABLE", price=3500000),
        SeatItemData(seatNumber="1B", cabinClass="BUSINESS", status="AVAILABLE", price=3500000),
        SeatItemData(seatNumber="12A", cabinClass="ECONOMY", status="AVAILABLE", price=1500000),
        SeatItemData(seatNumber="12B", cabinClass="ECONOMY", status="AVAILABLE", price=1500000),
    ]
    data = SeatMapResponseData(flightId=flight_id, totalSeats=len(seats), seats=seats)
    return ResponseEnvelope.ok(data=data)


@router.post("/lock", response_model=ResponseEnvelope[SeatLockResponseData])
async def lock_seats(req: SeatLockRequest):
    locked = [
        LockedSeatInfo(
            seatNumber=seat,
            lockToken=f"tok_{seat}_abc123",
            expiresAt="2026-10-24T06:05:00Z",
        )
        for seat in req.seat_numbers
    ]
    data = SeatLockResponseData(flightId=req.flight_id, lockedSeats=locked, ttlSeconds=300)
    return ResponseEnvelope.ok(data=data)


@router.post("/release", response_model=ResponseEnvelope[dict])
async def release_seat(req: SeatReleaseRequest):
    return ResponseEnvelope.ok(
        data={"message": f"Seat {req.seat_number} on flight {req.flight_id} released successfully"}
    )

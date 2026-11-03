from fastapi import APIRouter

from src.backend.flight_catalog.app.schemas.internal import (
    FlightSeatsSourceResponseData,
    FlightVerifyResponseData,
)
from src.backend.shared.envelopes.response import ResponseEnvelope

router = APIRouter(prefix="/internal/flights", tags=["Internal Flights"])


@router.get("/{flight_id}/verify", response_model=ResponseEnvelope[FlightVerifyResponseData])
async def verify_flight_internal(flight_id: str):
    data = FlightVerifyResponseData(
        flightId=flight_id,
        flightNumber="VN123",
        status="SCHEDULED",
        departureTime="2026-10-24T06:00:00Z",
        economyPrice=1500000,
        businessPrice=3500000,
    )
    return ResponseEnvelope.ok(data=data)


@router.get(
    "/{flight_id}/seats-source", response_model=ResponseEnvelope[FlightSeatsSourceResponseData]
)
async def get_flight_seats_source_internal(flight_id: str):
    data = FlightSeatsSourceResponseData(
        flightId=flight_id,
        planeId="plane_a350_001",
        totalSeats=305,
        cabinLayout={
            "sections": [
                {"cabinClass": "BUSINESS", "rows": [1, 2, 3], "seatsPerRow": ["A", "C", "D", "G"]},
                {
                    "cabinClass": "ECONOMY",
                    "rows": list(range(10, 35)),
                    "seatsPerRow": ["A", "B", "C", "D", "E", "F"],
                },
            ]
        },
    )
    return ResponseEnvelope.ok(data=data)

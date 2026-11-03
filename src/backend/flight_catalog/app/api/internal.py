from fastapi import APIRouter, Path

from src.backend.flight_catalog.app.schemas.internal import (
    FlightSeatsSourceResponseData,
    FlightVerifyResponseData,
)
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions import NotImplementedException

router = APIRouter(prefix="/internal/flights", tags=["Internal Flights"])


@router.get("/{flightId}/verify", response_model=ResponseEnvelope[FlightVerifyResponseData])
async def verify_flight_internal(flight_id: str = Path(..., alias="flightId")):
    raise NotImplementedException("Database-backed internal flight verification is not implemented yet in Sprint 2.")


@router.get("/{flightId}/seats-source", response_model=ResponseEnvelope[FlightSeatsSourceResponseData])
async def get_flight_seats_source_internal(flight_id: str = Path(..., alias="flightId")):
    raise NotImplementedException("Cabin-layout seat source is not implemented yet in Sprint 2.")

from fastapi import APIRouter, Depends, Path
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.flight_catalog.app.core.database import get_db_session
from src.backend.flight_catalog.app.schemas.internal import (
    FlightSeatsSourceResponseData,
    FlightVerifyResponseData,
)
from src.backend.flight_catalog.app.services.flight_service import FlightService
from src.backend.shared.envelopes.response import ResponseEnvelope

router = APIRouter(prefix="/internal/flights", tags=["Internal Flights"])


@router.get("/{flightId}/verify", response_model=ResponseEnvelope[FlightVerifyResponseData])
async def verify_flight_internal(
    flight_id: str = Path(..., alias="flightId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = FlightService(db)
    data = await service.verify_flight_internal(flight_id)
    return ResponseEnvelope.ok(data=data)


@router.get(
    "/{flightId}/seats-source", response_model=ResponseEnvelope[FlightSeatsSourceResponseData]
)
async def get_flight_seats_source_internal(
    flight_id: str = Path(..., alias="flightId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = FlightService(db)
    data = await service.get_seats_source_internal(flight_id)
    return ResponseEnvelope.ok(data=data)

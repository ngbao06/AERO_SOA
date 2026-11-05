from typing import Optional

from fastapi import APIRouter, Depends, Header, Path
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.flight_catalog.app.core.config import settings
from src.backend.flight_catalog.app.core.database import get_db_session
from src.backend.flight_catalog.app.schemas.internal import (
    FlightSeatsSourceResponseData,
    FlightVerifyResponseData,
)
from src.backend.flight_catalog.app.services.flight_service import FlightService
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions.base import AppException, ErrorCode


def verify_internal_secret(
    x_internal_service: Optional[str] = Header(None, alias="X-Internal-Service"),
    x_internal_secret: Optional[str] = Header(None, alias="X-Internal-Secret"),
) -> None:
    if (
        not x_internal_service
        or not x_internal_secret
        or x_internal_secret != settings.INTERNAL_SERVICE_SECRET
    ):
        raise AppException(
            code=ErrorCode.FORBIDDEN,
            message="Forbidden: Missing or invalid internal service credentials.",
            status_code=403,
        )


router = APIRouter(
    prefix="/internal/flights",
    tags=["Internal Flights"],
    dependencies=[Depends(verify_internal_secret)],
)


@router.get("/{flightId}/verify", response_model=ResponseEnvelope[FlightVerifyResponseData])
async def verify_flight_internal(
    flight_id: int = Path(..., alias="flightId", gt=0),
    db: AsyncSession = Depends(get_db_session),
):
    service = FlightService(db)
    data = await service.verify_flight_internal(flight_id)
    return ResponseEnvelope.ok(data=data)


@router.get(
    "/{flightId}/seats-source", response_model=ResponseEnvelope[FlightSeatsSourceResponseData]
)
async def get_flight_seats_source_internal(
    flight_id: int = Path(..., alias="flightId", gt=0),
    db: AsyncSession = Depends(get_db_session),
):
    service = FlightService(db)
    data = await service.get_seats_source_internal(flight_id)
    return ResponseEnvelope.ok(data=data)

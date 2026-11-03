from typing import List

from fastapi import APIRouter, Path, Query, status

from src.backend.flight_catalog.app.schemas.airport import (
    AirportCreateRequest,
    AirportResponseData,
    AirportStatusUpdateRequest,
    AirportUpdateRequest,
)
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions import NotImplementedException

router = APIRouter(prefix="/airports", tags=["Airports"])


@router.get("", response_model=ResponseEnvelope[List[AirportResponseData]])
async def list_airports(page: int = Query(1, ge=1), limit: int = Query(20, ge=1, le=100)):
    raise NotImplementedException("Database-backed airport listing is not implemented yet in Sprint 2.")


@router.post("", status_code=status.HTTP_201_CREATED, response_model=ResponseEnvelope[AirportResponseData])
async def create_airport(req: AirportCreateRequest):
    raise NotImplementedException("Airport creation is not implemented yet in Sprint 2.")


@router.get("/{airportId}", response_model=ResponseEnvelope[AirportResponseData])
async def get_airport(airport_id: str = Path(..., alias="airportId")):
    raise NotImplementedException("Airport lookup is not implemented yet in Sprint 2.")


@router.patch("/{airportId}", response_model=ResponseEnvelope[AirportResponseData])
async def update_airport(
    airport_id: str = Path(..., alias="airportId"),
    req: AirportUpdateRequest = None,
):
    raise NotImplementedException("Airport update is not implemented yet in Sprint 2.")


@router.patch("/{airportId}/status", response_model=ResponseEnvelope[AirportResponseData])
async def update_airport_status(
    airport_id: str = Path(..., alias="airportId"),
    req: AirportStatusUpdateRequest = None,
):
    raise NotImplementedException("Airport status update is not implemented yet in Sprint 2.")


@router.delete("/{airportId}", response_model=ResponseEnvelope[dict])
async def delete_airport(airport_id: str = Path(..., alias="airportId")):
    raise NotImplementedException("Airport soft deletion is not implemented yet in Sprint 2.")

from typing import List

from fastapi import APIRouter, Path, Query, status

from src.backend.flight_catalog.app.schemas.airline import (
    AirlineCreateRequest,
    AirlineResponseData,
    AirlineStatusUpdateRequest,
    AirlineUpdateRequest,
)
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions import NotImplementedException

router = APIRouter(prefix="/airlines", tags=["Airlines"])


@router.get("", response_model=ResponseEnvelope[List[AirlineResponseData]])
async def list_airlines(page: int = Query(1, ge=1), limit: int = Query(20, ge=1, le=100)):
    raise NotImplementedException("Database-backed airline listing is not implemented yet in Sprint 2.")


@router.post("", status_code=status.HTTP_201_CREATED, response_model=ResponseEnvelope[AirlineResponseData])
async def create_airline(req: AirlineCreateRequest):
    raise NotImplementedException("Airline creation is not implemented yet in Sprint 2.")


@router.get("/{airlineId}", response_model=ResponseEnvelope[AirlineResponseData])
async def get_airline(airline_id: str = Path(..., alias="airlineId")):
    raise NotImplementedException("Airline lookup is not implemented yet in Sprint 2.")


@router.patch("/{airlineId}", response_model=ResponseEnvelope[AirlineResponseData])
async def update_airline(
    airline_id: str = Path(..., alias="airlineId"),
    req: AirlineUpdateRequest = None,
):
    raise NotImplementedException("Airline update is not implemented yet in Sprint 2.")


@router.patch("/{airlineId}/status", response_model=ResponseEnvelope[AirlineResponseData])
async def update_airline_status(
    airline_id: str = Path(..., alias="airlineId"),
    req: AirlineStatusUpdateRequest = None,
):
    raise NotImplementedException("Airline status update is not implemented yet in Sprint 2.")


@router.delete("/{airlineId}", response_model=ResponseEnvelope[dict])
async def delete_airline(airline_id: str = Path(..., alias="airlineId")):
    raise NotImplementedException("Airline soft deletion is not implemented yet in Sprint 2.")

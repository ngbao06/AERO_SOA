from typing import List, Optional

from fastapi import APIRouter, Path, Query, status

from src.backend.flight_catalog.app.schemas.flight import (
    FlightAvailabilityData,
    FlightCreateRequest,
    FlightDetailResponseData,
    FlightSearchResultItem,
    FlightStatusUpdateRequest,
    FlightUpdateRequest,
)
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions import NotImplementedException

router = APIRouter(prefix="/flights", tags=["Flights"])


@router.get("/search", response_model=ResponseEnvelope[List[FlightSearchResultItem]])
async def search_flights(
    from_airport: Optional[str] = Query(None, alias="departureAirport"),
    to_airport: Optional[str] = Query(None, alias="arrivalAirport"),
    from_alias: Optional[str] = Query(None, alias="from"),
    to_alias: Optional[str] = Query(None, alias="to"),
    departure_date: Optional[str] = Query(None, alias="departureDate"),
    date: Optional[str] = Query(None),
    passengers: Optional[int] = Query(1),
    cabin_class: Optional[str] = Query("ECONOMY", alias="cabinClass"),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    page_size: Optional[int] = Query(None, alias="pageSize"),
    sort: Optional[str] = Query(None),
):
    raise NotImplementedException("Database-backed flight search and Redis caching are not implemented yet in Sprint 2.")


@router.get("", response_model=ResponseEnvelope[List[FlightDetailResponseData]])
async def list_flights_admin(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
):
    raise NotImplementedException("Database-backed flight listing is not implemented yet in Sprint 2.")


@router.post("", status_code=status.HTTP_201_CREATED, response_model=ResponseEnvelope[FlightDetailResponseData])
async def create_flight(req: FlightCreateRequest):
    raise NotImplementedException("Flight creation is not implemented yet in Sprint 2.")


@router.get("/{flightId}", response_model=ResponseEnvelope[FlightDetailResponseData])
async def get_flight_detail(flight_id: str = Path(..., alias="flightId")):
    raise NotImplementedException("Flight lookup is not implemented yet in Sprint 2.")


@router.patch("/{flightId}", response_model=ResponseEnvelope[FlightDetailResponseData])
async def update_flight(
    flight_id: str = Path(..., alias="flightId"),
    req: FlightUpdateRequest = None,
):
    raise NotImplementedException("Flight update is not implemented yet in Sprint 2.")


@router.get("/{flightId}/availability", response_model=ResponseEnvelope[FlightAvailabilityData])
async def get_flight_availability(flight_id: str = Path(..., alias="flightId")):
    raise NotImplementedException("Authoritative flight availability is not implemented yet in Sprint 2.")


@router.patch("/{flightId}/status", response_model=ResponseEnvelope[FlightDetailResponseData])
async def update_flight_status(
    flight_id: str = Path(..., alias="flightId"),
    req: FlightStatusUpdateRequest = None,
):
    raise NotImplementedException("Flight status transition is not implemented yet in Sprint 2.")


@router.delete("/{flightId}", response_model=ResponseEnvelope[dict])
async def delete_flight(flight_id: str = Path(..., alias="flightId")):
    raise NotImplementedException("Flight soft deletion is not implemented yet in Sprint 2.")

from typing import List, Optional

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.flight_catalog.app.core.database import get_db_session
from src.backend.flight_catalog.app.schemas.flight import (
    FlightAvailabilityData,
    FlightCreateRequest,
    FlightDetailResponseData,
    FlightSearchResultItem,
    FlightStatusUpdateRequest,
    FlightUpdateRequest,
)
from src.backend.flight_catalog.app.services.flight_service import FlightService
from src.backend.shared.envelopes.response import PaginationMeta, ResponseEnvelope
from src.backend.shared.exceptions.base import AppException, ErrorCode
from src.backend.shared.public_id import FlightId, public_id_path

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
    db: AsyncSession = Depends(get_db_session),
):
    dep = from_airport or from_alias or "HAN"
    arr = to_airport or to_alias or "SGN"
    d_date = departure_date or date or "2026-10-24"
    p_limit = page_size or limit

    service = FlightService(db)
    items, total = await service.search_flights(dep, arr, d_date, page, p_limit)
    meta = PaginationMeta(
        page=page,
        limit=p_limit,
        total=total,
        totalPages=(total + p_limit - 1) // p_limit if p_limit else 1,
    )
    return ResponseEnvelope.ok(data=items, pagination=meta)


@router.get("", response_model=ResponseEnvelope[List[FlightDetailResponseData]])
async def list_flights_admin(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    page_size: Optional[int] = Query(None, alias="pageSize", ge=1, le=100),
    keyword: Optional[str] = Query(None),
    flight_number: Optional[str] = Query(None, alias="flightNumber"),
    status_filter: Optional[str] = Query(None, alias="status"),
    include_deleted: bool = Query(False, alias="includeDeleted"),
    db: AsyncSession = Depends(get_db_session),
):
    eff_limit = page_size if page_size is not None else limit
    search_kw = flight_number or keyword
    service = FlightService(db)
    flights, total = await service.flight_repo.list_flights(
        page=page,
        limit=eff_limit,
        keyword=search_kw,
        status=status_filter,
        include_deleted=include_deleted,
    )
    items = [
        FlightDetailResponseData(
            id=str(f.id),
            flightId=str(f.id),
            flightNumber=f.flight_number,
            airlineId=str(f.airline_id),
            planeId=str(f.plane_id),
            departureAirportId=str(f.departure_airport_id),
            arrivalAirportId=str(f.arrival_airport_id),
            departureAirportCode=f.departure_airport.iata_code if f.departure_airport else "",
            arrivalAirportCode=f.arrival_airport.iata_code if f.arrival_airport else "",
            departureTime=f.departure_time.isoformat(),
            arrivalTime=f.arrival_time.isoformat(),
            status=f.status,
            economyPrice=float(f.base_price_economy),
            businessPrice=float(f.base_price_business),
            basePriceEconomy=float(f.base_price_economy),
            basePriceBusiness=float(f.base_price_business),
            availableSeats=f.plane.max_seats if f.plane else 0,
        )
        for f in flights
    ]
    meta = PaginationMeta(
        page=page, limit=limit, total=total, totalPages=(total + limit - 1) // limit if limit else 1
    )
    return ResponseEnvelope.ok(data=items, pagination=meta)


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[FlightDetailResponseData],
)
async def create_flight(
    req: FlightCreateRequest,
    db: AsyncSession = Depends(get_db_session),
):
    service = FlightService(db)
    data = await service.create_flight(req)
    return ResponseEnvelope.ok(data=data)


@router.get("/{flightId}", response_model=ResponseEnvelope[FlightDetailResponseData])
async def get_flight_detail(
    flight_id: FlightId = public_id_path("FLT", "flightId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = FlightService(db)
    data = await service.get_flight_detail(flight_id)
    return ResponseEnvelope.ok(data=data)


@router.patch("/{flightId}", response_model=ResponseEnvelope[FlightDetailResponseData])
async def update_flight(
    flight_id: FlightId = public_id_path("FLT", "flightId"),
    req: FlightUpdateRequest = ...,
    db: AsyncSession = Depends(get_db_session),
):
    if not (
        req.departure_time
        or req.arrival_time
        or req.economy_price
        or req.business_price
        or req.plane_id
    ):
        raise AppException(
            code=ErrorCode.VALIDATION_ERROR,
            message="At least one field must be provided to update flight.",
            status_code=422,
        )
    service = FlightService(db)
    data = await service.update_flight(flight_id, req)
    return ResponseEnvelope.ok(data=data, message="Flight updated successfully")


@router.get("/{flightId}/availability", response_model=ResponseEnvelope[FlightAvailabilityData])
async def get_flight_availability(
    flight_id: FlightId = public_id_path("FLT", "flightId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = FlightService(db)
    data = await service.get_flight_availability(flight_id)
    return ResponseEnvelope.ok(data=data, message="Flight availability retrieved successfully")


@router.patch("/{flightId}/status", response_model=ResponseEnvelope[FlightDetailResponseData])
async def update_flight_status(
    flight_id: FlightId = public_id_path("FLT", "flightId"),
    req: FlightStatusUpdateRequest = ...,
    db: AsyncSession = Depends(get_db_session),
):
    service = FlightService(db)
    data = await service.update_flight_status(flight_id, req)
    return ResponseEnvelope.ok(data=data, message="Flight status updated successfully")


@router.delete("/{flightId}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_flight(
    flight_id: FlightId = public_id_path("FLT", "flightId"),
    db: AsyncSession = Depends(get_db_session),
):
    service = FlightService(db)
    await service.delete_flight(flight_id)
    return None

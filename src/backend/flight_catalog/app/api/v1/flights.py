from typing import List, Optional

from fastapi import APIRouter, Query, status

from src.backend.flight_catalog.app.schemas.flight import (
    FlightCreateRequest,
    FlightDetailResponseData,
    FlightSearchResultItem,
    FlightStatusUpdateRequest,
    FlightUpdateRequest,
)
from src.backend.shared.envelopes.response import PaginationMeta, ResponseEnvelope

router = APIRouter(prefix="/flights", tags=["Flights"])


@router.get("/search", response_model=ResponseEnvelope[List[FlightSearchResultItem]])
async def search_flights(
    from_airport: str = Query(..., alias="from", min_length=3, max_length=3),
    to_airport: str = Query(..., alias="to", min_length=3, max_length=3),
    date: str = Query(..., examples=["2026-10-24"]),
    cabin_class: Optional[str] = Query("ECONOMY", alias="cabinClass"),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
):
    items = [
        FlightSearchResultItem(
            flightId="flig_sample_123",
            flightNumber="VN123",
            airlineName="Vietnam Airlines",
            airlineLogo="https://cdn.aero.vn/logos/vn.png",
            departureAirport=from_airport,
            arrivalAirport=to_airport,
            departureTime=f"{date}T06:00:00Z",
            arrivalTime=f"{date}T08:15:00Z",
            economyPrice=1500000,
            businessPrice=3500000,
            status="SCHEDULED",
        )
    ]
    meta = PaginationMeta(page=page, limit=limit, total=len(items), totalPages=1)
    return ResponseEnvelope.ok(data=items, pagination=meta)


@router.get("", response_model=ResponseEnvelope[List[FlightDetailResponseData]])
async def list_flights_admin(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
):
    items = [
        FlightDetailResponseData(
            flightId="flig_sample_123",
            flightNumber="VN123",
            airlineId="airl_vn_001",
            planeId="plane_a350_001",
            departureAirportCode="SGN",
            arrivalAirportCode="HAN",
            departureTime="2026-10-24T06:00:00Z",
            arrivalTime="2026-10-24T08:15:00Z",
            status="SCHEDULED",
            economyPrice=1500000,
            businessPrice=3500000,
            availableSeats=180,
        )
    ]
    meta = PaginationMeta(page=page, limit=limit, total=len(items), totalPages=1)
    return ResponseEnvelope.ok(data=items, pagination=meta)


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[FlightDetailResponseData],
)
async def create_flight(req: FlightCreateRequest):
    data = FlightDetailResponseData(
        flightId="flig_new_999",
        flightNumber=req.flight_number,
        airlineId=req.airline_id,
        planeId=req.plane_id,
        departureAirportCode="SGN",
        arrivalAirportCode="HAN",
        departureTime=req.departure_time,
        arrivalTime=req.arrival_time,
        status="SCHEDULED",
        economyPrice=req.economy_price,
        businessPrice=req.business_price,
        availableSeats=305,
    )
    return ResponseEnvelope.ok(data=data)


@router.get("/{flight_id}", response_model=ResponseEnvelope[FlightDetailResponseData])
async def get_flight_detail(flight_id: str):
    data = FlightDetailResponseData(
        flightId=flight_id,
        flightNumber="VN123",
        airlineId="airl_vn_001",
        planeId="plane_a350_001",
        departureAirportCode="SGN",
        arrivalAirportCode="HAN",
        departureTime="2026-10-24T06:00:00Z",
        arrivalTime="2026-10-24T08:15:00Z",
        status="SCHEDULED",
        economyPrice=1500000,
        businessPrice=3500000,
        availableSeats=180,
    )
    return ResponseEnvelope.ok(data=data)


@router.put("/{flight_id}", response_model=ResponseEnvelope[FlightDetailResponseData])
async def update_flight(flight_id: str, req: FlightUpdateRequest):
    data = FlightDetailResponseData(
        flightId=flight_id,
        flightNumber="VN123",
        airlineId="airl_vn_001",
        planeId=req.plane_id or "plane_a350_001",
        departureAirportCode="SGN",
        arrivalAirportCode="HAN",
        departureTime=req.departure_time or "2026-10-24T06:00:00Z",
        arrivalTime=req.arrival_time or "2026-10-24T08:15:00Z",
        status="SCHEDULED",
        economyPrice=req.economy_price or 1500000,
        businessPrice=req.business_price or 3500000,
        availableSeats=180,
    )
    return ResponseEnvelope.ok(data=data)


@router.patch("/{flight_id}/status", response_model=ResponseEnvelope[FlightDetailResponseData])
async def update_flight_status(flight_id: str, req: FlightStatusUpdateRequest):
    data = FlightDetailResponseData(
        flightId=flight_id,
        flightNumber="VN123",
        airlineId="airl_vn_001",
        planeId="plane_a350_001",
        departureAirportCode="SGN",
        arrivalAirportCode="HAN",
        departureTime="2026-10-24T06:00:00Z",
        arrivalTime="2026-10-24T08:15:00Z",
        status=req.status,
        economyPrice=1500000,
        businessPrice=3500000,
        availableSeats=180,
    )
    return ResponseEnvelope.ok(data=data)


@router.delete("/{flight_id}", response_model=ResponseEnvelope[dict])
async def delete_flight(flight_id: str):
    return ResponseEnvelope.ok(
        data={"message": f"Flight {flight_id} cancelled/deleted successfully"}
    )

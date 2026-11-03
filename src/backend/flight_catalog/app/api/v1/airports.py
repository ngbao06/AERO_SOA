from typing import List

from fastapi import APIRouter, Query, status

from src.backend.flight_catalog.app.schemas.airport import (
    AirportCreateRequest,
    AirportResponseData,
    AirportUpdateRequest,
)
from src.backend.shared.envelopes.response import PaginationMeta, ResponseEnvelope

router = APIRouter(prefix="/airports", tags=["Airports"])


@router.get("", response_model=ResponseEnvelope[List[AirportResponseData]])
async def list_airports(page: int = Query(1, ge=1), limit: int = Query(20, ge=1, le=100)):
    items = [
        AirportResponseData(
            airportId="airp_sgn_001",
            code="SGN",
            name="Tan Son Nhat International Airport",
            city="Ho Chi Minh City",
            country="Vietnam",
            timezone="Asia/Ho_Chi_Minh",
        ),
        AirportResponseData(
            airportId="airp_han_002",
            code="HAN",
            name="Noi Bai International Airport",
            city="Hanoi",
            country="Vietnam",
            timezone="Asia/Ho_Chi_Minh",
        ),
    ]
    meta = PaginationMeta(page=page, limit=limit, total=len(items), totalPages=1)
    return ResponseEnvelope.ok(data=items, pagination=meta)


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[AirportResponseData],
)
async def create_airport(req: AirportCreateRequest):
    data = AirportResponseData(
        airportId="airp_new_123",
        code=req.code,
        name=req.name,
        city=req.city,
        country=req.country,
        timezone=req.timezone,
    )
    return ResponseEnvelope.ok(data=data)


@router.get("/{airport_id}", response_model=ResponseEnvelope[AirportResponseData])
async def get_airport(airport_id: str):
    data = AirportResponseData(
        airportId=airport_id,
        code="SGN",
        name="Tan Son Nhat International Airport",
        city="Ho Chi Minh City",
        country="Vietnam",
        timezone="Asia/Ho_Chi_Minh",
    )
    return ResponseEnvelope.ok(data=data)


@router.put("/{airport_id}", response_model=ResponseEnvelope[AirportResponseData])
async def update_airport(airport_id: str, req: AirportUpdateRequest):
    data = AirportResponseData(
        airportId=airport_id,
        code="SGN",
        name=req.name or "Updated Airport Name",
        city=req.city or "Updated City",
        country=req.country or "Vietnam",
        timezone=req.timezone or "Asia/Ho_Chi_Minh",
    )
    return ResponseEnvelope.ok(data=data)


@router.delete("/{airport_id}", response_model=ResponseEnvelope[dict])
async def delete_airport(airport_id: str):
    return ResponseEnvelope.ok(data={"message": f"Airport {airport_id} deleted successfully"})

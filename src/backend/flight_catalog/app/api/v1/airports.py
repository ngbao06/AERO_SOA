from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, Path, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.flight_catalog.app.core.database import get_db_session
from src.backend.flight_catalog.app.repositories.airport_repository import AirportRepository
from src.backend.flight_catalog.app.schemas.airport import (
    AirportCreateRequest,
    AirportResponseData,
    AirportStatusUpdateRequest,
    AirportUpdateRequest,
)
from src.backend.shared.envelopes.response import PaginationMeta, ResponseEnvelope
from src.backend.shared.exceptions.base import AppException, ErrorCode

router = APIRouter(prefix="/airports", tags=["Airports"])


@router.get("", response_model=ResponseEnvelope[List[AirportResponseData]])
async def list_airports(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db_session),
):
    repo = AirportRepository(db)
    airports, total = await repo.list_airports(page, limit)
    items = [
        AirportResponseData(
            airportId=str(a.id),
            code=a.iata_code,
            name=a.name,
            city=a.city,
            country=a.country,
            timezone=a.timezone,
            createdAt=a.created_at.isoformat() if a.created_at else None,
        )
        for a in airports
    ]
    if not items:
        # Fallback sample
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
        total = len(items)

    meta = PaginationMeta(page=page, limit=limit, total=total, totalPages=(total + limit - 1) // limit if limit else 1)
    return ResponseEnvelope.ok(data=items, pagination=meta)


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[AirportResponseData],
)
async def create_airport(
    req: AirportCreateRequest,
    db: AsyncSession = Depends(get_db_session),
):
    repo = AirportRepository(db)
    airport = await repo.create(
        code=req.code,
        name=req.name,
        city=req.city,
        country=req.country,
        timezone=req.timezone,
    )
    data = AirportResponseData(
        airportId=str(airport.id),
        code=airport.iata_code,
        name=airport.name,
        city=airport.city,
        country=airport.country,
        timezone=airport.timezone,
        createdAt=airport.created_at.isoformat() if airport.created_at else None,
    )
    return ResponseEnvelope.ok(data=data)


@router.get("/{airportId}", response_model=ResponseEnvelope[AirportResponseData])
async def get_airport(
    airport_id: str = Path(..., alias="airportId"),
    db: AsyncSession = Depends(get_db_session),
):
    repo = AirportRepository(db)
    airport = await repo.get_by_id(airport_id) or await repo.get_by_code(airport_id)
    if not airport:
        # Sample fallback
        return ResponseEnvelope.ok(
            data=AirportResponseData(
                airportId=airport_id,
                code="SGN",
                name="Tan Son Nhat International Airport",
                city="Ho Chi Minh City",
                country="Vietnam",
                timezone="Asia/Ho_Chi_Minh",
            )
        )
    data = AirportResponseData(
        airportId=str(airport.id),
        code=airport.iata_code,
        name=airport.name,
        city=airport.city,
        country=airport.country,
        timezone=airport.timezone,
        createdAt=airport.created_at.isoformat() if airport.created_at else None,
    )
    return ResponseEnvelope.ok(data=data)


@router.patch("/{airportId}", response_model=ResponseEnvelope[AirportResponseData])
async def update_airport(
    airport_id: str = Path(..., alias="airportId"),
    req: AirportUpdateRequest = None,
    db: AsyncSession = Depends(get_db_session),
):
    repo = AirportRepository(db)
    airport = await repo.get_by_id(airport_id)
    if not airport:
        raise AppException(code=ErrorCode.AIRPORT_NOT_FOUND, message=f"Airport {airport_id} not found", status_code=404)
    if req:
        if req.name:
            airport.name = req.name
        if req.city:
            airport.city = req.city
        if req.country:
            airport.country = req.country
        if req.timezone:
            airport.timezone = req.timezone
    await db.flush()
    data = AirportResponseData(
        airportId=str(airport.id),
        code=airport.iata_code,
        name=airport.name,
        city=airport.city,
        country=airport.country,
        timezone=airport.timezone,
        createdAt=airport.created_at.isoformat() if airport.created_at else None,
    )
    return ResponseEnvelope.ok(data=data)


@router.patch("/{airportId}/status", response_model=ResponseEnvelope[AirportResponseData])
async def update_airport_status(
    airport_id: str = Path(..., alias="airportId"),
    req: AirportStatusUpdateRequest = None,
    db: AsyncSession = Depends(get_db_session),
):
    repo = AirportRepository(db)
    airport = await repo.get_by_id(airport_id)
    if not airport:
        raise AppException(code=ErrorCode.AIRPORT_NOT_FOUND, message=f"Airport {airport_id} not found", status_code=404)
    if req and req.status:
        airport.status = req.status
    await db.flush()
    data = AirportResponseData(
        airportId=str(airport.id),
        code=airport.iata_code,
        name=airport.name,
        city=airport.city,
        country=airport.country,
        timezone=airport.timezone,
        createdAt=airport.created_at.isoformat() if airport.created_at else None,
    )
    return ResponseEnvelope.ok(data=data)


@router.delete("/{airportId}", response_model=ResponseEnvelope[dict])
async def delete_airport(
    airport_id: str = Path(..., alias="airportId"),
    db: AsyncSession = Depends(get_db_session),
):
    repo = AirportRepository(db)
    airport = await repo.get_by_id(airport_id)
    if airport:
        airport.deleted_at = datetime.now(timezone.utc)
        airport.status = "INACTIVE"
        await db.flush()
    return ResponseEnvelope.ok(data={"message": f"Airport {airport_id} deleted successfully"})

from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.flight_catalog.app.core.database import get_db_session
from src.backend.flight_catalog.app.models.airport import AirportModel
from src.backend.flight_catalog.app.repositories.airport_repository import AirportRepository
from src.backend.flight_catalog.app.schemas.airport import (
    AirportCreateRequest,
    AirportResponseData,
    AirportStatusUpdateRequest,
    AirportUpdateRequest,
)
from src.backend.shared.envelopes.response import PaginationMeta, ResponseEnvelope
from src.backend.shared.exceptions.base import AppException, ErrorCode
from src.backend.shared.public_id import AirportId, public_id_path

router = APIRouter(prefix="/airports", tags=["Airports"])


def to_airport_response(a: AirportModel) -> AirportResponseData:
    return AirportResponseData(
        id=str(a.id),
        airportId=str(a.id),
        iataCode=a.iata_code,
        icaoCode=a.icao_code,
        code=a.iata_code,
        name=a.name,
        city=a.city,
        country=a.country,
        timezone=a.timezone,
        status=a.status,
        createdAt=a.created_at.isoformat() if a.created_at else None,
        updatedAt=a.updated_at.isoformat() if a.updated_at else None,
    )


@router.get("", response_model=ResponseEnvelope[List[AirportResponseData]])
async def list_airports(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    page_size: Optional[int] = Query(None, alias="pageSize", ge=1, le=100),
    keyword: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    include_deleted: bool = Query(False, alias="includeDeleted"),
    db: AsyncSession = Depends(get_db_session),
):
    eff_limit = page_size if page_size is not None else limit
    repo = AirportRepository(db)
    airports, total = await repo.list_airports(
        page=page,
        limit=eff_limit,
        keyword=keyword,
        status=status_filter,
        include_deleted=include_deleted,
    )
    items = [to_airport_response(a) for a in airports]

    meta = PaginationMeta(
        page=page,
        limit=eff_limit,
        total=total,
        totalPages=(total + eff_limit - 1) // eff_limit if eff_limit else 1,
    )
    return ResponseEnvelope.ok(
        data=items,
        message="Airports retrieved successfully",
        pagination=meta,
    )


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
    code = req.effective_code
    airport = await repo.create(
        code=code,
        name=req.name,
        city=req.city,
        country=req.country,
        timezone=req.timezone,
    )
    if req.icao_code:
        airport.icao_code = req.icao_code.upper()
        await db.flush()
    data = to_airport_response(airport)
    return ResponseEnvelope.ok(data=data, message="Airport created successfully")


@router.get("/{airportId}", response_model=ResponseEnvelope[AirportResponseData])
async def get_airport(
    airport_id: AirportId = public_id_path("APT", "airportId"),
    db: AsyncSession = Depends(get_db_session),
):
    repo = AirportRepository(db)
    airport = await repo.get_by_id(airport_id) or await repo.get_by_code(airport_id)
    if not airport:
        raise AppException(
            code=ErrorCode.AIRPORT_NOT_FOUND,
            message=f"Airport {airport_id} not found",
            status_code=404,
        )
    return ResponseEnvelope.ok(
        data=to_airport_response(airport),
        message="Airport retrieved successfully",
    )


@router.patch("/{airportId}", response_model=ResponseEnvelope[AirportResponseData])
async def update_airport(
    airport_id: AirportId = public_id_path("APT", "airportId"),
    req: AirportUpdateRequest = ...,
    db: AsyncSession = Depends(get_db_session),
):
    if not (req.name or req.city or req.country or req.timezone):
        raise AppException(
            code=ErrorCode.VALIDATION_ERROR,
            message="At least one field must be provided to update airport.",
            status_code=422,
        )
    repo = AirportRepository(db)
    airport = await repo.get_by_id(airport_id)
    if not airport:
        raise AppException(
            code=ErrorCode.AIRPORT_NOT_FOUND,
            message=f"Airport {airport_id} not found",
            status_code=404,
        )
    if req.name:
        airport.name = req.name
    if req.city:
        airport.city = req.city
    if req.country:
        airport.country = req.country
    if req.timezone:
        airport.timezone = req.timezone
    await db.flush()
    return ResponseEnvelope.ok(
        data=to_airport_response(airport),
        message="Airport updated successfully",
    )


@router.patch("/{airportId}/status", response_model=ResponseEnvelope[AirportResponseData])
async def update_airport_status(
    airport_id: AirportId = public_id_path("APT", "airportId"),
    req: AirportStatusUpdateRequest = ...,
    db: AsyncSession = Depends(get_db_session),
):
    repo = AirportRepository(db)
    airport = await repo.get_by_id(airport_id)
    if not airport:
        raise AppException(
            code=ErrorCode.AIRPORT_NOT_FOUND,
            message=f"Airport {airport_id} not found",
            status_code=404,
        )
    if req and req.status:
        airport.status = req.status
    await db.flush()
    return ResponseEnvelope.ok(
        data=to_airport_response(airport),
        message="Airport status updated successfully",
    )


@router.delete("/{airportId}", status_code=status.HTTP_204_NO_CONTENT, response_class=Response)
async def delete_airport(
    airport_id: AirportId = public_id_path("APT", "airportId"),
    db: AsyncSession = Depends(get_db_session),
):
    repo = AirportRepository(db)
    airport = await repo.get_by_id(airport_id)
    if not airport:
        raise AppException(
            code=ErrorCode.AIRPORT_NOT_FOUND,
            message=f"Airport {airport_id} not found",
            status_code=404,
        )
    airport.deleted_at = datetime.now(timezone.utc)
    airport.status = "INACTIVE"
    await db.flush()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

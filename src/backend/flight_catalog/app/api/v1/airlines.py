from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.flight_catalog.app.core.database import get_db_session
from src.backend.flight_catalog.app.models.airline import AirlineModel
from src.backend.flight_catalog.app.repositories.airline_repository import AirlineRepository
from src.backend.flight_catalog.app.schemas.airline import (
    AirlineCreateRequest,
    AirlineResponseData,
    AirlineStatusUpdateRequest,
    AirlineUpdateRequest,
)
from src.backend.shared.envelopes.response import PaginationMeta, ResponseEnvelope
from src.backend.shared.exceptions.base import AppException, ErrorCode
from src.backend.shared.public_id import AirlineId, public_id_path

router = APIRouter(prefix="/airlines", tags=["Airlines"])


def to_airline_response(a: AirlineModel) -> AirlineResponseData:
    return AirlineResponseData(
        id=a.id,
        airlineId=a.id,
        code=a.code,
        name=a.name,
        country=a.country or "Vietnam",
        status=a.status or "ACTIVE",
        logoUrl="https://cdn.aero.vn/logos/vn.png",
        createdAt=a.created_at.isoformat() if a.created_at else None,
        updatedAt=a.updated_at.isoformat() if a.updated_at else None,
    )


@router.get("", response_model=ResponseEnvelope[List[AirlineResponseData]])
async def list_airlines(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    page_size: Optional[int] = Query(None, alias="pageSize", ge=1, le=100),
    keyword: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    include_deleted: bool = Query(False, alias="includeDeleted"),
    db: AsyncSession = Depends(get_db_session),
):
    eff_limit = page_size if page_size is not None else limit
    repo = AirlineRepository(db)
    airlines, total = await repo.list_airlines(
        page=page,
        limit=eff_limit,
        keyword=keyword,
        status=status_filter,
        include_deleted=include_deleted,
    )
    items = [to_airline_response(a) for a in airlines]

    meta = PaginationMeta(
        page=page,
        limit=eff_limit,
        total=total,
        totalPages=(total + eff_limit - 1) // eff_limit if eff_limit else 1,
    )
    return ResponseEnvelope.ok(
        data=items,
        message="Airlines retrieved successfully",
        pagination=meta,
    )


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[AirlineResponseData],
)
async def create_airline(
    req: AirlineCreateRequest,
    db: AsyncSession = Depends(get_db_session),
):
    repo = AirlineRepository(db)
    airline = await repo.create(code=req.code, name=req.name)
    data = to_airline_response(airline)
    return ResponseEnvelope.ok(data=data, message="Airline created successfully")


@router.get("/{airlineId}", response_model=ResponseEnvelope[AirlineResponseData])
async def get_airline(
    airline_id: AirlineId = public_id_path("AIR", "airlineId"),
    db: AsyncSession = Depends(get_db_session),
):
    repo = AirlineRepository(db)
    airline = await repo.get_by_id(airline_id) or await repo.get_by_code(str(airline_id))
    if not airline:
        raise AppException(
            code=ErrorCode.AIRLINE_NOT_FOUND,
            message=f"Airline {airline_id} not found",
            status_code=404,
        )
    return ResponseEnvelope.ok(
        data=to_airline_response(airline),
        message="Airline retrieved successfully",
    )


@router.patch("/{airlineId}", response_model=ResponseEnvelope[AirlineResponseData])
async def update_airline(
    airline_id: AirlineId = public_id_path("AIR", "airlineId"),
    req: AirlineUpdateRequest = ...,
    db: AsyncSession = Depends(get_db_session),
):
    if not (req.name or req.logo_url):
        raise AppException(
            code=ErrorCode.VALIDATION_ERROR,
            message="At least one field must be provided to update airline.",
            status_code=422,
        )
    repo = AirlineRepository(db)
    airline = await repo.get_by_id(airline_id)
    if not airline:
        raise AppException(
            code=ErrorCode.AIRLINE_NOT_FOUND,
            message=f"Airline {airline_id} not found",
            status_code=404,
        )
    if req.name:
        airline.name = req.name
    await db.flush()
    return ResponseEnvelope.ok(
        data=to_airline_response(airline),
        message="Airline updated successfully",
    )


@router.patch("/{airlineId}/status", response_model=ResponseEnvelope[AirlineResponseData])
async def update_airline_status(
    airline_id: AirlineId = public_id_path("AIR", "airlineId"),
    req: AirlineStatusUpdateRequest = ...,
    db: AsyncSession = Depends(get_db_session),
):
    repo = AirlineRepository(db)
    airline = await repo.get_by_id(airline_id)
    if not airline:
        raise AppException(
            code=ErrorCode.AIRLINE_NOT_FOUND,
            message=f"Airline {airline_id} not found",
            status_code=404,
        )
    if req and req.status:
        airline.status = req.status
    await db.flush()
    return ResponseEnvelope.ok(
        data=to_airline_response(airline),
        message="Airline status updated successfully",
    )


@router.delete("/{airlineId}", status_code=status.HTTP_204_NO_CONTENT, response_class=Response)
async def delete_airline(
    airline_id: AirlineId = public_id_path("AIR", "airlineId"),
    db: AsyncSession = Depends(get_db_session),
):
    repo = AirlineRepository(db)
    airline = await repo.get_by_id(airline_id)
    if not airline:
        raise AppException(
            code=ErrorCode.AIRLINE_NOT_FOUND,
            message=f"Airline {airline_id} not found",
            status_code=404,
        )
    airline.deleted_at = datetime.now(timezone.utc)
    airline.status = "INACTIVE"
    await db.flush()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

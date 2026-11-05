from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.flight_catalog.app.core.database import get_db_session
from src.backend.flight_catalog.app.models.plane import PlaneModel
from src.backend.flight_catalog.app.repositories.plane_repository import PlaneRepository
from src.backend.flight_catalog.app.schemas.plane import (
    PlaneCreateRequest,
    PlaneResponseData,
    PlaneStatusUpdateRequest,
    PlaneUpdateRequest,
)
from src.backend.flight_catalog.app.utils.cabin_layout import validate_cabin_layout
from src.backend.shared.envelopes.response import PaginationMeta, ResponseEnvelope
from src.backend.shared.exceptions.base import AppException, ErrorCode
from src.backend.shared.public_id import PlaneId, public_id_path

router = APIRouter(prefix="/planes", tags=["Planes"])


def to_plane_response(p: PlaneModel) -> PlaneResponseData:
    layout = p.cabin_layout or {"sections": []}
    return PlaneResponseData(
        id=str(p.id),
        planeId=str(p.id),
        airlineId=str(p.airline_id),
        registrationCode=p.registration_code,
        model=p.registration_code,
        maxSeats=p.max_seats,
        seatCapacity=p.max_seats,
        totalSeats=p.max_seats,
        cabinLayout=layout,
        seatMap=layout,
        status=p.status or "ACTIVE",
        createdAt=p.created_at.isoformat() if p.created_at else None,
        updatedAt=p.updated_at.isoformat() if p.updated_at else None,
    )


@router.get("", response_model=ResponseEnvelope[List[PlaneResponseData]])
async def list_planes(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    page_size: Optional[int] = Query(None, alias="pageSize", ge=1, le=100),
    keyword: Optional[str] = Query(None),
    status_filter: Optional[str] = Query(None, alias="status"),
    include_deleted: bool = Query(False, alias="includeDeleted"),
    db: AsyncSession = Depends(get_db_session),
):
    eff_limit = page_size if page_size is not None else limit
    repo = PlaneRepository(db)
    planes, total = await repo.list_planes(
        page=page,
        limit=eff_limit,
        keyword=keyword,
        status=status_filter,
        include_deleted=include_deleted,
    )
    items = [to_plane_response(p) for p in planes]

    meta = PaginationMeta(
        page=page,
        limit=eff_limit,
        total=total,
        totalPages=(total + eff_limit - 1) // eff_limit if eff_limit else 1,
    )
    return ResponseEnvelope.ok(
        data=items,
        message="Planes retrieved successfully",
        pagination=meta,
    )


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[PlaneResponseData],
)
async def create_plane(
    req: PlaneCreateRequest,
    db: AsyncSession = Depends(get_db_session),
):
    validate_cabin_layout(req.cabin_layout, expected_total_seats=req.total_seats)

    repo = PlaneRepository(db)
    plane = await repo.create(
        airline_id=req.airline_id,
        registration_code=req.model,
        max_seats=req.total_seats,
        cabin_layout=req.cabin_layout,
    )
    data = to_plane_response(plane)
    return ResponseEnvelope.ok(data=data, message="Plane created successfully")


@router.get("/{planeId}", response_model=ResponseEnvelope[PlaneResponseData])
async def get_plane(
    plane_id: PlaneId = public_id_path("PLN", "planeId"),
    db: AsyncSession = Depends(get_db_session),
):
    repo = PlaneRepository(db)
    plane = await repo.get_by_id(plane_id)
    if not plane:
        raise AppException(
            code=ErrorCode.PLANE_NOT_FOUND,
            message=f"Plane {plane_id} not found",
            status_code=404,
        )
    return ResponseEnvelope.ok(
        data=to_plane_response(plane),
        message="Plane retrieved successfully",
    )


@router.patch("/{planeId}", response_model=ResponseEnvelope[PlaneResponseData])
async def update_plane(
    plane_id: PlaneId = public_id_path("PLN", "planeId"),
    req: PlaneUpdateRequest = ...,
    db: AsyncSession = Depends(get_db_session),
):
    if not (req.model or req.total_seats or req.cabin_layout or req.airline_id):
        raise AppException(
            code=ErrorCode.VALIDATION_ERROR,
            message="At least one field must be provided to update plane.",
            status_code=422,
        )
    repo = PlaneRepository(db)
    plane = await repo.get_by_id(plane_id)
    if not plane:
        raise AppException(
            code=ErrorCode.PLANE_NOT_FOUND,
            message=f"Plane {plane_id} not found",
            status_code=404,
        )

    # Determine effective total seats and effective cabin layout
    eff_total_seats = req.total_seats if req.total_seats is not None else plane.max_seats
    eff_cabin_layout = req.cabin_layout if req.cabin_layout is not None else plane.cabin_layout

    # Validate layout and seat count consistency before mutating
    validate_cabin_layout(eff_cabin_layout, expected_total_seats=eff_total_seats)

    if req.model:
        plane.registration_code = req.model
    if req.total_seats is not None:
        plane.max_seats = req.total_seats
    if req.cabin_layout is not None:
        plane.cabin_layout = req.cabin_layout
    await db.flush()
    return ResponseEnvelope.ok(
        data=to_plane_response(plane),
        message="Plane updated successfully",
    )


@router.patch("/{planeId}/status", response_model=ResponseEnvelope[PlaneResponseData])
async def update_plane_status(
    plane_id: PlaneId = public_id_path("PLN", "planeId"),
    req: PlaneStatusUpdateRequest = ...,
    db: AsyncSession = Depends(get_db_session),
):
    repo = PlaneRepository(db)
    plane = await repo.get_by_id(plane_id)
    if not plane:
        raise AppException(
            code=ErrorCode.PLANE_NOT_FOUND,
            message=f"Plane {plane_id} not found",
            status_code=404,
        )
    if req and req.status:
        plane.status = req.status
    await db.flush()
    return ResponseEnvelope.ok(
        data=to_plane_response(plane),
        message="Plane status updated successfully",
    )


@router.delete("/{planeId}", status_code=status.HTTP_204_NO_CONTENT, response_class=Response)
async def delete_plane(
    plane_id: PlaneId = public_id_path("PLN", "planeId"),
    db: AsyncSession = Depends(get_db_session),
):
    repo = PlaneRepository(db)
    plane = await repo.get_by_id(plane_id)
    if not plane:
        raise AppException(
            code=ErrorCode.PLANE_NOT_FOUND,
            message=f"Plane {plane_id} not found",
            status_code=404,
        )
    plane.deleted_at = datetime.now(timezone.utc)
    plane.status = "INACTIVE"
    await db.flush()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

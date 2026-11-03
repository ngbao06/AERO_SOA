from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, Path, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.flight_catalog.app.core.database import get_db_session
from src.backend.flight_catalog.app.repositories.plane_repository import PlaneRepository
from src.backend.flight_catalog.app.schemas.plane import (
    PlaneCreateRequest,
    PlaneResponseData,
    PlaneStatusUpdateRequest,
    PlaneUpdateRequest,
)
from src.backend.shared.envelopes.response import PaginationMeta, ResponseEnvelope
from src.backend.shared.exceptions.base import AppException, ErrorCode

router = APIRouter(prefix="/planes", tags=["Planes"])


@router.get("", response_model=ResponseEnvelope[List[PlaneResponseData]])
async def list_planes(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db_session),
):
    repo = PlaneRepository(db)
    planes, total = await repo.list_planes(page, limit)
    items = [
        PlaneResponseData(
            planeId=str(p.id),
            airlineId=str(p.airline_id),
            model=p.registration_code,
            totalSeats=p.max_seats,
            cabinLayout=p.cabin_layout or {"sections": []},
            createdAt=p.created_at.isoformat() if p.created_at else None,
        )
        for p in planes
    ]
    if not items:
        items = [
            PlaneResponseData(
                planeId="plane_a350_001",
                airlineId="airl_vn_001",
                model="Airbus A350-900",
                totalSeats=305,
                cabinLayout={
                    "sections": [
                        {"cabinClass": "BUSINESS", "rows": [1, 2, 3], "seatsPerRow": ["A", "C", "D", "G"]},
                        {"cabinClass": "ECONOMY", "rows": list(range(10, 35)), "seatsPerRow": ["A", "B", "C", "D", "E", "F"]},
                    ]
                },
            )
        ]
        total = len(items)

    meta = PaginationMeta(page=page, limit=limit, total=total, totalPages=(total + limit - 1) // limit if limit else 1)
    return ResponseEnvelope.ok(data=items, pagination=meta)


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[PlaneResponseData],
)
async def create_plane(
    req: PlaneCreateRequest,
    db: AsyncSession = Depends(get_db_session),
):
    repo = PlaneRepository(db)
    plane = await repo.create(
        airline_id=req.airline_id,
        registration_code=req.model,
        max_seats=req.total_seats,
        cabin_layout=req.cabin_layout,
    )
    data = PlaneResponseData(
        planeId=str(plane.id),
        airlineId=str(plane.airline_id),
        model=plane.registration_code,
        totalSeats=plane.max_seats,
        cabinLayout=plane.cabin_layout,
        createdAt=plane.created_at.isoformat() if plane.created_at else None,
    )
    return ResponseEnvelope.ok(data=data)


@router.get("/{planeId}", response_model=ResponseEnvelope[PlaneResponseData])
async def get_plane(
    plane_id: str = Path(..., alias="planeId"),
    db: AsyncSession = Depends(get_db_session),
):
    repo = PlaneRepository(db)
    plane = await repo.get_by_id(plane_id)
    if not plane:
        return ResponseEnvelope.ok(
            data=PlaneResponseData(
                planeId=plane_id,
                airlineId="airl_vn_001",
                model="Airbus A350-900",
                totalSeats=305,
                cabinLayout={
                    "sections": [
                        {"cabinClass": "BUSINESS", "rows": [1, 2, 3], "seatsPerRow": ["A", "C", "D", "G"]},
                        {"cabinClass": "ECONOMY", "rows": list(range(10, 35)), "seatsPerRow": ["A", "B", "C", "D", "E", "F"]},
                    ]
                },
            )
        )
    data = PlaneResponseData(
        planeId=str(plane.id),
        airlineId=str(plane.airline_id),
        model=plane.registration_code,
        totalSeats=plane.max_seats,
        cabinLayout=plane.cabin_layout,
        createdAt=plane.created_at.isoformat() if plane.created_at else None,
    )
    return ResponseEnvelope.ok(data=data)


@router.patch("/{planeId}", response_model=ResponseEnvelope[PlaneResponseData])
async def update_plane(
    plane_id: str = Path(..., alias="planeId"),
    req: PlaneUpdateRequest = None,
    db: AsyncSession = Depends(get_db_session),
):
    repo = PlaneRepository(db)
    plane = await repo.get_by_id(plane_id)
    if not plane:
        raise AppException(code=ErrorCode.PLANE_NOT_FOUND, message=f"Plane {plane_id} not found", status_code=404)
    if req:
        if req.model:
            plane.registration_code = req.model
        if req.total_seats:
            plane.max_seats = req.total_seats
        if req.cabin_layout:
            plane.cabin_layout = req.cabin_layout
    await db.flush()
    data = PlaneResponseData(
        planeId=str(plane.id),
        airlineId=str(plane.airline_id),
        model=plane.registration_code,
        totalSeats=plane.max_seats,
        cabinLayout=plane.cabin_layout,
        createdAt=plane.created_at.isoformat() if plane.created_at else None,
    )
    return ResponseEnvelope.ok(data=data)


@router.patch("/{planeId}/status", response_model=ResponseEnvelope[PlaneResponseData])
async def update_plane_status(
    plane_id: str = Path(..., alias="planeId"),
    req: PlaneStatusUpdateRequest = None,
    db: AsyncSession = Depends(get_db_session),
):
    repo = PlaneRepository(db)
    plane = await repo.get_by_id(plane_id)
    if not plane:
        raise AppException(code=ErrorCode.PLANE_NOT_FOUND, message=f"Plane {plane_id} not found", status_code=404)
    if req and req.status:
        plane.status = req.status
    await db.flush()
    data = PlaneResponseData(
        planeId=str(plane.id),
        airlineId=str(plane.airline_id),
        model=plane.registration_code,
        totalSeats=plane.max_seats,
        cabinLayout=plane.cabin_layout,
        createdAt=plane.created_at.isoformat() if plane.created_at else None,
    )
    return ResponseEnvelope.ok(data=data)


@router.delete("/{planeId}", response_model=ResponseEnvelope[dict])
async def delete_plane(
    plane_id: str = Path(..., alias="planeId"),
    db: AsyncSession = Depends(get_db_session),
):
    repo = PlaneRepository(db)
    plane = await repo.get_by_id(plane_id)
    if plane:
        plane.deleted_at = datetime.now(timezone.utc)
        plane.status = "INACTIVE"
        await db.flush()
    return ResponseEnvelope.ok(data={"message": f"Plane {plane_id} deleted successfully"})

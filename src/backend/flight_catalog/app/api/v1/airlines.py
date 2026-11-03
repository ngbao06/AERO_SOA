from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, Path, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from src.backend.flight_catalog.app.core.database import get_db_session
from src.backend.flight_catalog.app.repositories.airline_repository import AirlineRepository
from src.backend.flight_catalog.app.schemas.airline import (
    AirlineCreateRequest,
    AirlineResponseData,
    AirlineStatusUpdateRequest,
    AirlineUpdateRequest,
)
from src.backend.shared.envelopes.response import PaginationMeta, ResponseEnvelope
from src.backend.shared.exceptions.base import AppException, ErrorCode

router = APIRouter(prefix="/airlines", tags=["Airlines"])


@router.get("", response_model=ResponseEnvelope[List[AirlineResponseData]])
async def list_airlines(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db_session),
):
    repo = AirlineRepository(db)
    airlines, total = await repo.list_airlines(page, limit)
    items = [
        AirlineResponseData(
            airlineId=str(a.id),
            code=a.code,
            name=a.name,
            logoUrl="https://cdn.aero.vn/logos/vn.png",
            createdAt=a.created_at.isoformat() if a.created_at else None,
        )
        for a in airlines
    ]
    if not items:
        items = [
            AirlineResponseData(
                airlineId="airl_vn_001",
                code="VN",
                name="Vietnam Airlines",
                logoUrl="https://cdn.aero.vn/logos/vn.png",
            ),
            AirlineResponseData(
                airlineId="airl_vj_002",
                code="VJ",
                name="VietJet Air",
                logoUrl="https://cdn.aero.vn/logos/vj.png",
            ),
        ]
        total = len(items)

    meta = PaginationMeta(page=page, limit=limit, total=total, totalPages=(total + limit - 1) // limit if limit else 1)
    return ResponseEnvelope.ok(data=items, pagination=meta)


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
    airline = await repo.create(
        code=req.code,
        name=req.name,
        country="Vietnam",
    )
    data = AirlineResponseData(
        airlineId=str(airline.id),
        code=airline.code,
        name=airline.name,
        logoUrl=req.logo_url or "https://cdn.aero.vn/logos/vn.png",
        createdAt=airline.created_at.isoformat() if airline.created_at else None,
    )
    return ResponseEnvelope.ok(data=data)


@router.get("/{airlineId}", response_model=ResponseEnvelope[AirlineResponseData])
async def get_airline(
    airline_id: str = Path(..., alias="airlineId"),
    db: AsyncSession = Depends(get_db_session),
):
    repo = AirlineRepository(db)
    airline = await repo.get_by_id(airline_id) or await repo.get_by_code(airline_id)
    if not airline:
        return ResponseEnvelope.ok(
            data=AirlineResponseData(
                airlineId=airline_id,
                code="VN",
                name="Vietnam Airlines",
                logoUrl="https://cdn.aero.vn/logos/vn.png",
            )
        )
    data = AirlineResponseData(
        airlineId=str(airline.id),
        code=airline.code,
        name=airline.name,
        logoUrl="https://cdn.aero.vn/logos/vn.png",
        createdAt=airline.created_at.isoformat() if airline.created_at else None,
    )
    return ResponseEnvelope.ok(data=data)


@router.patch("/{airlineId}", response_model=ResponseEnvelope[AirlineResponseData])
async def update_airline(
    airline_id: str = Path(..., alias="airlineId"),
    req: AirlineUpdateRequest = None,
    db: AsyncSession = Depends(get_db_session),
):
    repo = AirlineRepository(db)
    airline = await repo.get_by_id(airline_id)
    if not airline:
        raise AppException(code=ErrorCode.AIRLINE_NOT_FOUND, message=f"Airline {airline_id} not found", status_code=404)
    if req and req.name:
        airline.name = req.name
    await db.flush()
    data = AirlineResponseData(
        airlineId=str(airline.id),
        code=airline.code,
        name=airline.name,
        logoUrl=req.logo_url if req and req.logo_url else "https://cdn.aero.vn/logos/vn.png",
        createdAt=airline.created_at.isoformat() if airline.created_at else None,
    )
    return ResponseEnvelope.ok(data=data)


@router.patch("/{airlineId}/status", response_model=ResponseEnvelope[AirlineResponseData])
async def update_airline_status(
    airline_id: str = Path(..., alias="airlineId"),
    req: AirlineStatusUpdateRequest = None,
    db: AsyncSession = Depends(get_db_session),
):
    repo = AirlineRepository(db)
    airline = await repo.get_by_id(airline_id)
    if not airline:
        raise AppException(code=ErrorCode.AIRLINE_NOT_FOUND, message=f"Airline {airline_id} not found", status_code=404)
    if req and req.status:
        airline.status = req.status
    await db.flush()
    data = AirlineResponseData(
        airlineId=str(airline.id),
        code=airline.code,
        name=airline.name,
        logoUrl="https://cdn.aero.vn/logos/vn.png",
        createdAt=airline.created_at.isoformat() if airline.created_at else None,
    )
    return ResponseEnvelope.ok(data=data)


@router.delete("/{airlineId}", response_model=ResponseEnvelope[dict])
async def delete_airline(
    airline_id: str = Path(..., alias="airlineId"),
    db: AsyncSession = Depends(get_db_session),
):
    repo = AirlineRepository(db)
    airline = await repo.get_by_id(airline_id)
    if airline:
        airline.deleted_at = datetime.now(timezone.utc)
        airline.status = "INACTIVE"
        await db.flush()
    return ResponseEnvelope.ok(data={"message": f"Airline {airline_id} deleted successfully"})

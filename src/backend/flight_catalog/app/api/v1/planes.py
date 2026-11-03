from typing import List

from fastapi import APIRouter, Path, Query, status

from src.backend.flight_catalog.app.schemas.plane import (
    PlaneCreateRequest,
    PlaneResponseData,
    PlaneStatusUpdateRequest,
    PlaneUpdateRequest,
)
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions import NotImplementedException

router = APIRouter(prefix="/planes", tags=["Planes"])


@router.get("", response_model=ResponseEnvelope[List[PlaneResponseData]])
async def list_planes(page: int = Query(1, ge=1), limit: int = Query(20, ge=1, le=100)):
    raise NotImplementedException("Database-backed plane listing is not implemented yet in Sprint 2.")


@router.post("", status_code=status.HTTP_201_CREATED, response_model=ResponseEnvelope[PlaneResponseData])
async def create_plane(req: PlaneCreateRequest):
    raise NotImplementedException("Plane creation is not implemented yet in Sprint 2.")


@router.get("/{planeId}", response_model=ResponseEnvelope[PlaneResponseData])
async def get_plane(plane_id: str = Path(..., alias="planeId")):
    raise NotImplementedException("Plane lookup is not implemented yet in Sprint 2.")


@router.patch("/{planeId}", response_model=ResponseEnvelope[PlaneResponseData])
async def update_plane(
    plane_id: str = Path(..., alias="planeId"),
    req: PlaneUpdateRequest = None,
):
    raise NotImplementedException("Plane update is not implemented yet in Sprint 2.")


@router.patch("/{planeId}/status", response_model=ResponseEnvelope[PlaneResponseData])
async def update_plane_status(
    plane_id: str = Path(..., alias="planeId"),
    req: PlaneStatusUpdateRequest = None,
):
    raise NotImplementedException("Plane status update is not implemented yet in Sprint 2.")


@router.delete("/{planeId}", response_model=ResponseEnvelope[dict])
async def delete_plane(plane_id: str = Path(..., alias="planeId")):
    raise NotImplementedException("Plane soft deletion is not implemented yet in Sprint 2.")

from typing import List

from fastapi import APIRouter, Query, status

from src.backend.flight_catalog.app.schemas.plane import (
    PlaneCreateRequest,
    PlaneResponseData,
    PlaneUpdateRequest,
)
from src.backend.shared.envelopes.response import PaginationMeta, ResponseEnvelope

router = APIRouter(prefix="/planes", tags=["Planes"])


@router.get("", response_model=ResponseEnvelope[List[PlaneResponseData]])
async def list_planes(page: int = Query(1, ge=1), limit: int = Query(20, ge=1, le=100)):
    items = [
        PlaneResponseData(
            planeId="plane_a350_001",
            airlineId="airl_vn_001",
            model="Airbus A350-900",
            totalSeats=305,
            cabinLayout={
                "sections": [
                    {
                        "cabinClass": "BUSINESS",
                        "rows": [1, 2, 3],
                        "seatsPerRow": ["A", "C", "D", "G"],
                    },
                    {
                        "cabinClass": "ECONOMY",
                        "rows": list(range(10, 35)),
                        "seatsPerRow": ["A", "B", "C", "D", "E", "F"],
                    },
                ]
            },
        )
    ]
    meta = PaginationMeta(page=page, limit=limit, total=len(items), totalPages=1)
    return ResponseEnvelope.ok(data=items, pagination=meta)


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[PlaneResponseData],
)
async def create_plane(req: PlaneCreateRequest):
    data = PlaneResponseData(
        planeId="plane_new_123",
        airlineId=req.airline_id,
        model=req.model,
        totalSeats=req.total_seats,
        cabinLayout=req.cabin_layout,
    )
    return ResponseEnvelope.ok(data=data)


@router.get("/{plane_id}", response_model=ResponseEnvelope[PlaneResponseData])
async def get_plane(plane_id: str):
    data = PlaneResponseData(
        planeId=plane_id,
        airlineId="airl_vn_001",
        model="Airbus A350-900",
        totalSeats=305,
        cabinLayout={
            "sections": [
                {"cabinClass": "BUSINESS", "rows": [1, 2, 3], "seatsPerRow": ["A", "C", "D", "G"]},
                {
                    "cabinClass": "ECONOMY",
                    "rows": list(range(10, 35)),
                    "seatsPerRow": ["A", "B", "C", "D", "E", "F"],
                },
            ]
        },
    )
    return ResponseEnvelope.ok(data=data)


@router.put("/{plane_id}", response_model=ResponseEnvelope[PlaneResponseData])
async def update_plane(plane_id: str, req: PlaneUpdateRequest):
    data = PlaneResponseData(
        planeId=plane_id,
        airlineId="airl_vn_001",
        model=req.model or "Airbus A350-900",
        totalSeats=req.total_seats or 305,
        cabinLayout=req.cabin_layout or {"sections": []},
    )
    return ResponseEnvelope.ok(data=data)


@router.delete("/{plane_id}", response_model=ResponseEnvelope[dict])
async def delete_plane(plane_id: str):
    return ResponseEnvelope.ok(data={"message": f"Plane {plane_id} deleted successfully"})

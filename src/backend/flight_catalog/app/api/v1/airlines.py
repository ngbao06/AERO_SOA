from typing import List

from fastapi import APIRouter, Query, status

from src.backend.flight_catalog.app.schemas.airline import (
    AirlineCreateRequest,
    AirlineResponseData,
    AirlineUpdateRequest,
)
from src.backend.shared.envelopes.response import PaginationMeta, ResponseEnvelope

router = APIRouter(prefix="/airlines", tags=["Airlines"])


@router.get("", response_model=ResponseEnvelope[List[AirlineResponseData]])
async def list_airlines(page: int = Query(1, ge=1), limit: int = Query(20, ge=1, le=100)):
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
    meta = PaginationMeta(page=page, limit=limit, total=len(items), totalPages=1)
    return ResponseEnvelope.ok(data=items, pagination=meta)


@router.post(
    "",
    status_code=status.HTTP_201_CREATED,
    response_model=ResponseEnvelope[AirlineResponseData],
)
async def create_airline(req: AirlineCreateRequest):
    data = AirlineResponseData(
        airlineId="airl_new_123",
        code=req.code,
        name=req.name,
        logoUrl=req.logo_url,
    )
    return ResponseEnvelope.ok(data=data)


@router.get("/{airline_id}", response_model=ResponseEnvelope[AirlineResponseData])
async def get_airline(airline_id: str):
    data = AirlineResponseData(
        airlineId=airline_id,
        code="VN",
        name="Vietnam Airlines",
        logoUrl="https://cdn.aero.vn/logos/vn.png",
    )
    return ResponseEnvelope.ok(data=data)


@router.put("/{airline_id}", response_model=ResponseEnvelope[AirlineResponseData])
async def update_airline(airline_id: str, req: AirlineUpdateRequest):
    data = AirlineResponseData(
        airlineId=airline_id,
        code="VN",
        name=req.name or "Vietnam Airlines",
        logoUrl=req.logo_url or "https://cdn.aero.vn/logos/vn.png",
    )
    return ResponseEnvelope.ok(data=data)


@router.delete("/{airline_id}", response_model=ResponseEnvelope[dict])
async def delete_airline(airline_id: str):
    return ResponseEnvelope.ok(data={"message": f"Airline {airline_id} deleted successfully"})

from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field


class CabinSectionData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    cabin_class: str = Field(..., alias="cabinClass", example="BUSINESS")
    rows: List[int] = Field(..., example=[1, 2, 3])
    seats_per_row: List[str] = Field(..., alias="seatsPerRow", example=["A", "C", "D", "G"])


class CabinLayoutData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    sections: List[CabinSectionData]


class PlaneCreateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    airline_id: str = Field(..., alias="airlineId")
    model: str = Field(..., example="Airbus A350-900")
    total_seats: int = Field(..., alias="totalSeats", ge=1, example=305)
    cabin_layout: Dict[str, Any] = Field(..., alias="cabinLayout")


class PlaneUpdateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    model: Optional[str] = None
    total_seats: Optional[int] = Field(None, alias="totalSeats", ge=1)
    cabin_layout: Optional[Dict[str, Any]] = Field(None, alias="cabinLayout")


class PlaneStatusUpdateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    status: str
    reason: Optional[str] = None


class PlaneResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str = Field(..., alias="id")
    plane_id: str = Field(..., alias="planeId")
    airline_id: str = Field(..., alias="airlineId")
    model: str
    seat_capacity: int = Field(..., alias="seatCapacity")
    total_seats: int = Field(..., alias="totalSeats")
    cabin_layout: Dict[str, Any] = Field(..., alias="cabinLayout")
    seat_map: Dict[str, Any] = Field(default_factory=dict, alias="seatMap")
    status: str = Field(default="ACTIVE")
    created_at: Optional[str] = Field(None, alias="createdAt")
    updated_at: Optional[str] = Field(None, alias="updatedAt")

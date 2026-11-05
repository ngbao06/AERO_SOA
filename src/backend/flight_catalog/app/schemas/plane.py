from typing import Any, Dict, List, Optional

from pydantic import AliasChoices, BaseModel, ConfigDict, Field

from src.backend.shared.public_id import AirlineId, PlaneId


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

    airline_id: AirlineId = Field(..., alias="airlineId")
    registration_code: str = Field(
        ...,
        validation_alias=AliasChoices("registrationCode", "model"),
        serialization_alias="registrationCode",
        example="VN-A123",
    )
    max_seats: int = Field(
        ...,
        validation_alias=AliasChoices("maxSeats", "totalSeats"),
        serialization_alias="maxSeats",
        ge=1,
        example=180,
    )
    cabin_layout: Dict[str, Any] = Field(..., alias="cabinLayout")

    @property
    def model(self) -> str:
        return self.registration_code

    @property
    def total_seats(self) -> int:
        return self.max_seats


class PlaneUpdateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    registration_code: Optional[str] = Field(
        None,
        validation_alias=AliasChoices("registrationCode", "model"),
        serialization_alias="registrationCode",
    )
    airline_id: Optional[AirlineId] = Field(None, alias="airlineId")
    max_seats: Optional[int] = Field(
        None,
        validation_alias=AliasChoices("maxSeats", "totalSeats"),
        serialization_alias="maxSeats",
        ge=1,
    )
    cabin_layout: Optional[Dict[str, Any]] = Field(None, alias="cabinLayout")

    @property
    def model(self) -> Optional[str]:
        return self.registration_code

    @property
    def total_seats(self) -> Optional[int]:
        return self.max_seats


class PlaneStatusUpdateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    status: str
    reason: Optional[str] = None


class PlaneResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: PlaneId = Field(..., alias="id")
    plane_id: PlaneId = Field(..., alias="planeId")
    airline_id: AirlineId = Field(..., alias="airlineId")
    registration_code: str = Field(
        ...,
        validation_alias=AliasChoices("registrationCode", "model"),
        serialization_alias="registrationCode",
        alias="registrationCode",
    )
    model: str
    max_seats: int = Field(
        ...,
        validation_alias=AliasChoices("maxSeats", "totalSeats", "seatCapacity"),
        serialization_alias="maxSeats",
        alias="maxSeats",
    )
    seat_capacity: int = Field(..., alias="seatCapacity")
    total_seats: int = Field(..., alias="totalSeats")
    cabin_layout: Dict[str, Any] = Field(..., alias="cabinLayout")
    seat_map: Dict[str, Any] = Field(default_factory=dict, alias="seatMap")
    status: str = Field(default="ACTIVE")
    created_at: Optional[str] = Field(None, alias="createdAt")
    updated_at: Optional[str] = Field(None, alias="updatedAt")

from typing import Optional

from pydantic import AliasChoices, BaseModel, ConfigDict, Field

from src.backend.shared.public_id import AirportId


class AirportCreateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    iata_code: str = Field(
        ...,
        validation_alias=AliasChoices("iataCode", "code"),
        serialization_alias="iataCode",
        min_length=3,
        max_length=3,
        example="SGN",
    )
    icao_code: str = Field(
        default="VVTS",
        alias="icaoCode",
        min_length=4,
        max_length=4,
        example="VVTS",
    )
    name: str = Field(..., example="Tan Son Nhat International Airport")
    city: str = Field(..., example="Ho Chi Minh City")
    country: str = Field(..., example="Vietnam")
    timezone: str = Field(default="Asia/Ho_Chi_Minh", example="Asia/Ho_Chi_Minh")

    @property
    def effective_code(self) -> str:
        return self.iata_code.upper()


class AirportUpdateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    name: Optional[str] = None
    city: Optional[str] = None
    country: Optional[str] = None
    timezone: Optional[str] = None
    icao_code: Optional[str] = Field(None, alias="icaoCode")


class AirportStatusUpdateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    status: str
    reason: Optional[str] = None


class AirportResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: AirportId = Field(..., alias="id")
    airport_id: AirportId = Field(..., alias="airportId")
    iata_code: Optional[str] = Field(None, alias="iataCode")
    icao_code: Optional[str] = Field(None, alias="icaoCode")
    code: str
    name: str
    city: str
    country: str
    timezone: str
    status: str = Field(default="ACTIVE")
    created_at: Optional[str] = Field(None, alias="createdAt")
    updated_at: Optional[str] = Field(None, alias="updatedAt")

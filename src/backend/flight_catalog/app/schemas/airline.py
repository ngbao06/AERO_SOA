from typing import Optional

from pydantic import BaseModel, ConfigDict, Field

from src.backend.shared.public_id import AirlineId


class AirlineCreateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    code: str = Field(..., min_length=2, max_length=3, example="VN")
    name: str = Field(..., example="Vietnam Airlines")
    country: str = Field(default="Vietnam", example="Vietnam")
    logo_url: Optional[str] = Field(
        None, alias="logoUrl", example="https://cdn.aero.vn/logos/vn.png"
    )


class AirlineUpdateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    name: Optional[str] = None
    country: Optional[str] = None
    logo_url: Optional[str] = Field(None, alias="logoUrl")


class AirlineStatusUpdateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    status: str
    reason: Optional[str] = None


class AirlineResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: AirlineId = Field(..., alias="id")
    airline_id: AirlineId = Field(..., alias="airlineId")
    code: str
    name: str
    country: Optional[str] = "Vietnam"
    logo_url: Optional[str] = Field(None, alias="logoUrl")
    status: str = Field(default="ACTIVE")
    created_at: Optional[str] = Field(None, alias="createdAt")
    updated_at: Optional[str] = Field(None, alias="updatedAt")

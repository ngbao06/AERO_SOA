from typing import Optional

from pydantic import BaseModel, ConfigDict, Field


class AirlineCreateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    code: str = Field(..., min_length=2, max_length=3, example="VN")
    name: str = Field(..., example="Vietnam Airlines")
    logo_url: Optional[str] = Field(
        None, alias="logoUrl", example="https://cdn.aero.vn/logos/vn.png"
    )


class AirlineUpdateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    name: Optional[str] = None
    logo_url: Optional[str] = Field(None, alias="logoUrl")


class AirlineStatusUpdateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    status: str
    reason: Optional[str] = None


class AirlineResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    airline_id: str = Field(..., alias="airlineId")
    code: str
    name: str
    logo_url: Optional[str] = Field(None, alias="logoUrl")
    created_at: Optional[str] = Field(None, alias="createdAt")

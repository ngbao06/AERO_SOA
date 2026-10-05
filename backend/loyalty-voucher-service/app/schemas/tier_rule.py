from pydantic import BaseModel, Field, ConfigDict
from pydantic.alias_generators import to_camel
from typing import Optional
from uuid import UUID
from datetime import datetime
from app.models.postgres_models import LoyaltyTierEnum, TierRuleStatusEnum

class TierRuleBase(BaseModel):
    tier: LoyaltyTierEnum
    minimum_points: int = Field(ge=0, serialization_alias="minimumPoints", validation_alias="minimumPoints")
    minimum_flight_miles: int = Field(default=0, ge=0, serialization_alias="minimumFlightMiles", validation_alias="minimumFlightMiles")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

class TierRuleCreate(TierRuleBase):
    pass

class TierRuleUpdate(BaseModel):
    minimum_points: Optional[int] = Field(default=None, ge=0, serialization_alias="minimumPoints", validation_alias="minimumPoints")
    minimum_flight_miles: Optional[int] = Field(default=None, ge=0, serialization_alias="minimumFlightMiles", validation_alias="minimumFlightMiles")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

class TierRuleStatusUpdate(BaseModel):
    status: TierRuleStatusEnum
    reason: str

    model_config = ConfigDict(populate_by_name=True)

class TierRuleResponse(TierRuleBase):
    status: TierRuleStatusEnum = TierRuleStatusEnum.ACTIVE
    id: UUID
    created_at: datetime = Field(serialization_alias="createdAt")
    updated_at: datetime = Field(serialization_alias="updatedAt")

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

class TierRuleListResponse(BaseModel):
    items: list[TierRuleResponse]

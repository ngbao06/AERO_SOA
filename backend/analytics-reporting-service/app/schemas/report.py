from pydantic import BaseModel, ConfigDict, Field
from typing import Optional, Any
from datetime import datetime
import uuid

# Models for the Read-Models stored in MongoDB

class FlightOccupancy(BaseModel):
    id: str
    flight_id: str
    total_seats: int = 0
    sold_seats: int = 0
    departure_time: datetime
    status: str
    updated_at: datetime
    
    model_config = ConfigDict(populate_by_name=True)

class DailyRevenue(BaseModel):
    id: str
    date: str # YYYY-MM-DD
    total_revenue: float = 0.0
    successful_bookings: int = 0
    updated_at: datetime
    
    model_config = ConfigDict(populate_by_name=True)

class RoutePopularity(BaseModel):
    id: str
    route_key: str # e.g., "SGN-HAN"
    bookings_count: int = 0
    total_revenue: float = 0.0
    updated_at: datetime
    
    model_config = ConfigDict(populate_by_name=True)

from enum import Enum
from pydantic import model_validator

class Period(BaseModel):
    from_date: datetime = Field(alias="from")
    to_date: datetime = Field(alias="to")
    model_config = ConfigDict(populate_by_name=True)

class SnapshotType(str, Enum):
    DAILY = "DAILY"
    WEEKLY = "WEEKLY"
    MONTHLY = "MONTHLY"

class ReportSnapshot(BaseModel):
    snapshot_type: str = Field(alias="snapshotType")
    period_start: datetime = Field(alias="periodStart")
    period_end: datetime = Field(alias="periodEnd")
    metrics: dict[str, Any]
    generated_at: datetime = Field(alias="generatedAt")
    
    model_config = ConfigDict(populate_by_name=True)

class RebuildSnapshotRequest(BaseModel):
    snapshotType: SnapshotType
    from_date: datetime = Field(alias="from")
    to_date: datetime = Field(alias="to")
    
    @model_validator(mode="after")
    def check_dates(self) -> 'RebuildSnapshotRequest':
        if self.from_date and self.to_date and self.from_date > self.to_date:
            raise ValueError("from must be before or equal to to")
        return self

# API Response Models

class DashboardMetricsResponse(BaseModel):
    period: Period
    metrics: dict[str, Any]
    
    model_config = ConfigDict(populate_by_name=True)

class RevenueResponse(BaseModel):
    groupBy: str
    items: list[dict[str, Any]]
    from_date: datetime = Field(alias="from")
    to_date: datetime = Field(alias="to")
    
    model_config = ConfigDict(populate_by_name=True)

class LoadFactorResponse(BaseModel):
    soldSeats: int
    totalSeats: int
    loadFactor: float
    from_date: datetime = Field(alias="from")
    to_date: datetime = Field(alias="to")
    flightId: Optional[str] = None
    
    model_config = ConfigDict(populate_by_name=True)

class ReportSnapshotResponse(BaseModel):
    items: list[ReportSnapshot]

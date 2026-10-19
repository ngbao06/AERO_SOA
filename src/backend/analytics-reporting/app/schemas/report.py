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

class ReportSnapshot(BaseModel):
    snapshotType: str
    periodStart: datetime
    periodEnd: datetime
    generatedAt: datetime
    metrics: dict[str, Any]
    
    model_config = ConfigDict(populate_by_name=True)

# API Response Models

class DashboardMetricsResponse(BaseModel):
    period: dict[str, datetime]
    metrics: dict[str, Any]

class RevenueItem(BaseModel):
    key: str
    revenue: str
    bookingCount: int

class RevenueResponse(BaseModel):
    groupBy: str
    items: list[RevenueItem]
    from_: datetime = Field(..., alias="from")
    to: datetime
    
    model_config = ConfigDict(populate_by_name=True)

class LoadFactorResponse(BaseModel):
    soldSeats: int
    totalSeats: int
    loadFactor: float
    from_: datetime = Field(..., alias="from")
    to: datetime
    flightId: Optional[str] = None
    
    model_config = ConfigDict(populate_by_name=True)

class SnapshotListResponse(BaseModel):
    items: list[ReportSnapshot]

from pydantic import field_validator, model_validator

class RebuildSnapshotRequest(BaseModel):
    snapshotType: str
    from_: datetime = Field(..., alias="from")
    to: datetime
    
    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    @field_validator("snapshotType")
    @classmethod
    def validate_snapshot_type(cls, v: str) -> str:
        allowed = ["DAILY", "WEEKLY", "MONTHLY"]
        if v not in allowed:
            raise ValueError(f"Invalid snapshotType. Allowed values: {', '.join(allowed)}")
        return v

    @model_validator(mode="after")
    def validate_dates(self):
        if self.from_ > self.to:
            raise ValueError("Invalid date range: 'from' must be before or equal to 'to'")
        return self

class RebuildSnapshotResponse(BaseModel):
    jobId: str
    status: str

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
    id: str
    snapshot_type: str # e.g. "DAILY", "WEEKLY", "MONTHLY"
    period_start: datetime
    period_end: datetime
    data: dict[str, Any]
    created_at: datetime
    
    model_config = ConfigDict(populate_by_name=True)

# API Response Models

class DashboardMetricsResponse(BaseModel):
    period: dict[str, datetime]
    metrics: dict[str, Any]

class RevenueItem(BaseModel):
    key: str
    revenue: str
    bookingCount: int

    model_config = ConfigDict(populate_by_name=True)

class RevenueResponse(BaseModel):
    groupBy: str
    items: list[RevenueItem]
    from_date: str = Field(alias="from")
    to_date: str = Field(alias="to")

    model_config = ConfigDict(populate_by_name=True)

class LoadFactorResponse(BaseModel):
    soldSeats: int
    totalSeats: int
    loadFactor: float
    from_date: str = Field(alias="from")
    to_date: str = Field(alias="to")
    flightId: Optional[str] = None

    model_config = ConfigDict(populate_by_name=True)

class SnapshotItem(BaseModel):
    snapshotType: str
    periodStart: datetime
    periodEnd: datetime
    generatedAt: datetime
    metrics: dict[str, Any]

    model_config = ConfigDict(populate_by_name=True)

class SnapshotListResponse(BaseModel):
    items: list[SnapshotItem]

    model_config = ConfigDict(populate_by_name=True)

from enum import Enum

class GroupByEnum(str, Enum):
    day = "day"
    airline = "airline"
    route = "route"

class SnapshotTypeEnum(str, Enum):
    DAILY = "DAILY"
    WEEKLY = "WEEKLY"
    MONTHLY = "MONTHLY"

class SnapshotRebuildRequest(BaseModel):
    snapshotType: SnapshotTypeEnum
    from_date: datetime = Field(alias="from")
    to_date: datetime = Field(alias="to")

    model_config = ConfigDict(populate_by_name=True)

class SnapshotRebuildResponse(BaseModel):
    jobId: str
    status: str

    model_config = ConfigDict(populate_by_name=True)

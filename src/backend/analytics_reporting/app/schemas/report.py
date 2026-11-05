from typing import Any, Dict, List, Optional

from pydantic import BaseModel, ConfigDict, Field

from src.backend.shared.public_id import FlightId


class DashboardPeriod(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    from_date: str = Field(..., alias="from", example="2026-09-01T00:00:00Z")
    to_date: str = Field(..., alias="to", example="2026-09-10T23:59:59Z")


class DashboardMetrics(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    total_revenue: str = Field(..., alias="totalRevenue", example="125000000.00")
    successful_bookings: int = Field(..., alias="successfulBookings", example=120)
    sold_seats: int = Field(..., alias="soldSeats", example=180)
    total_seats: int = Field(..., alias="totalSeats", example=240)
    load_factor: float = Field(..., alias="loadFactor", example=0.75)


class DashboardMetricsData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    period: DashboardPeriod
    metrics: DashboardMetrics


class RevenueItem(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    key: str = Field(..., example="VN")
    revenue: str = Field(..., example="125000000.00")
    booking_count: int = Field(..., alias="bookingCount", example=120)


class RevenueReportData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    group_by: str = Field(..., alias="groupBy", example="airline")
    items: List[RevenueItem]
    from_date: str = Field(..., alias="from")
    to_date: str = Field(..., alias="to")


class LoadFactorReportData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    sold_seats: int = Field(..., alias="soldSeats", example=180)
    total_seats: int = Field(..., alias="totalSeats", example=240)
    load_factor: float = Field(..., alias="loadFactor", example=0.75)
    from_date: str = Field(..., alias="from")
    to_date: str = Field(..., alias="to")
    flight_id: Optional[FlightId] = Field(None, alias="flightId")


class ReportSnapshotItem(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    snapshot_type: str = Field(..., alias="snapshotType", example="DAILY")
    period_start: str = Field(..., alias="periodStart")
    period_end: str = Field(..., alias="periodEnd")
    generated_at: str = Field(..., alias="generatedAt")
    metrics: Dict[str, Any]


class RebuildSnapshotRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    snapshot_type: str = Field(..., alias="snapshotType", example="DAILY")
    from_date: str = Field(..., alias="from", example="2026-09-01T00:00:00Z")
    to_date: str = Field(..., alias="to", example="2026-09-10T23:59:59Z")


class RebuildSnapshotQueuedData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    job_id: str = Field(..., alias="jobId")
    status: str = Field("QUEUED", example="QUEUED")

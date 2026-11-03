from typing import Any, Dict, List

from pydantic import BaseModel, ConfigDict, Field


class RevenueSummaryItem(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    date: str
    total_revenue: float = Field(..., alias="totalRevenue")
    booking_count: int = Field(..., alias="bookingCount")


class RevenueReportResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    period: str = Field(..., example="LAST_30_DAYS")
    total_revenue: float = Field(..., alias="totalRevenue")
    daily_breakdown: List[RevenueSummaryItem] = Field(..., alias="dailyBreakdown")


class FlightOccupancyItem(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    flight_id: str = Field(..., alias="flightId")
    flight_number: str = Field(..., alias="flightNumber")
    route: str = Field(..., example="SGN - HAN")
    total_seats: int = Field(..., alias="totalSeats")
    booked_seats: int = Field(..., alias="bookedSeats")
    occupancy_rate: float = Field(..., alias="occupancyRate", example=85.5)


class FlightOccupancyReportResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    average_occupancy_rate: float = Field(..., alias="averageOccupancyRate")
    flights: List[FlightOccupancyItem]


class CustomerSummaryReportResponseData(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    total_customers: int = Field(..., alias="totalCustomers")
    active_customers: int = Field(..., alias="activeCustomers")
    tier_distribution: Dict[str, int] = Field(..., alias="tierDistribution")


class ChartSeriesItem(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    label: str
    data: List[float]


class ChartDataResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    chart_type: str = Field(..., alias="chartType", example="LINE")
    labels: List[str]
    series: List[ChartSeriesItem]
    metadata: Dict[str, Any] = Field(default_factory=dict)

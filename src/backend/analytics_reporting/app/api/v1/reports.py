from fastapi import APIRouter, Query

from src.backend.analytics_reporting.app.schemas.report import (
    ChartDataResponse,
    ChartSeriesItem,
    CustomerSummaryReportResponseData,
    FlightOccupancyItem,
    FlightOccupancyReportResponseData,
    RevenueReportResponseData,
    RevenueSummaryItem,
)
from src.backend.shared.envelopes.response import ResponseEnvelope

router = APIRouter(prefix="/reports", tags=["Reports & Analytics"])


@router.get("/revenue", response_model=ResponseEnvelope[RevenueReportResponseData])
async def get_revenue_report(period: str = Query("LAST_30_DAYS")):
    data = RevenueReportResponseData(
        period=period,
        totalRevenue=450000000,
        dailyBreakdown=[
            RevenueSummaryItem(date="2026-10-20", totalRevenue=15000000, bookingCount=10),
            RevenueSummaryItem(date="2026-10-21", totalRevenue=18000000, bookingCount=12),
        ],
    )
    return ResponseEnvelope.ok(data=data)


@router.get(
    "/flights-occupancy", response_model=ResponseEnvelope[FlightOccupancyReportResponseData]
)
async def get_flights_occupancy_report():
    data = FlightOccupancyReportResponseData(
        averageOccupancyRate=88.5,
        flights=[
            FlightOccupancyItem(
                flightId="flig_sample_123",
                flightNumber="VN123",
                route="SGN - HAN",
                totalSeats=305,
                bookedSeats=270,
                occupancyRate=88.5,
            )
        ],
    )
    return ResponseEnvelope.ok(data=data)


@router.get("/customer-summary", response_model=ResponseEnvelope[CustomerSummaryReportResponseData])
async def get_customer_summary_report():
    data = CustomerSummaryReportResponseData(
        totalCustomers=1250,
        activeCustomers=980,
        tierDistribution={"SILVER": 900, "GOLD": 250, "DIAMOND": 100},
    )
    return ResponseEnvelope.ok(data=data)


@router.get("/charts", response_model=ResponseEnvelope[ChartDataResponse])
async def get_charts_data(chart_type: str = Query("REVENUE_TREND")):
    data = ChartDataResponse(
        chartType="LINE",
        labels=["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
        series=[
            ChartSeriesItem(
                label="Doanh thu (triệu VNĐ)",
                data=[12.5, 18.2, 14.0, 22.1, 28.5, 35.0, 31.2],
            )
        ],
        metadata={"unit": "VND_MILLION", "currency": "VND"},
    )
    return ResponseEnvelope.ok(data=data)

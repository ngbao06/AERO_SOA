from typing import List, Optional

from fastapi import APIRouter, Query, status

from src.backend.analytics_reporting.app.schemas.report import (
    DashboardMetricsData,
    LoadFactorReportData,
    RebuildSnapshotQueuedData,
    RebuildSnapshotRequest,
    ReportSnapshotItem,
    RevenueReportData,
)
from src.backend.analytics_reporting.app.services.report_service import ReportService
from src.backend.shared.envelopes.response import ResponseEnvelope

router = APIRouter(prefix="/reports", tags=["Reports & Analytics"])


@router.get("/dashboard", response_model=ResponseEnvelope[DashboardMetricsData])
async def get_dashboard_metrics(
    from_date: str = Query(..., alias="from"),
    to_date: str = Query(..., alias="to"),
):
    service = ReportService()
    data = await service.get_dashboard_metrics(from_date, to_date)
    return ResponseEnvelope.success_response(data=data)


@router.get("/revenue", response_model=ResponseEnvelope[RevenueReportData])
async def get_revenue_report(
    group_by: str = Query("airline", alias="groupBy"),
    from_date: str = Query(..., alias="from"),
    to_date: str = Query(..., alias="to"),
):
    service = ReportService()
    data = await service.get_revenue_report(group_by, from_date, to_date)
    return ResponseEnvelope.success_response(data=data)


@router.get("/load-factor", response_model=ResponseEnvelope[LoadFactorReportData])
async def get_load_factor_report(
    from_date: str = Query(..., alias="from"),
    to_date: str = Query(..., alias="to"),
    flight_id: Optional[str] = Query(None, alias="flightId"),
):
    service = ReportService()
    data = await service.get_load_factor_report(from_date, to_date, flight_id=flight_id)
    return ResponseEnvelope.success_response(data=data)


@router.get("/snapshots", response_model=ResponseEnvelope[List[ReportSnapshotItem]])
async def list_report_snapshots(
    snapshot_type: Optional[str] = Query(None, alias="snapshotType"),
    limit: int = Query(20, ge=1, le=100),
):
    service = ReportService()
    data = await service.list_snapshots(snapshot_type=snapshot_type, limit=limit)
    return ResponseEnvelope.success_response(data=data)


@router.post(
    "/snapshots/rebuild",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=ResponseEnvelope[RebuildSnapshotQueuedData],
)
async def rebuild_report_snapshots(req: RebuildSnapshotRequest):
    service = ReportService()
    data = await service.rebuild_snapshots(req)
    return ResponseEnvelope.success_response(data=data)

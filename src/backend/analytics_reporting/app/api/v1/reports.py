from datetime import datetime, timedelta, timezone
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
from src.backend.shared.exceptions.base import AppException, ErrorCode
from src.backend.shared.public_id import FlightId, public_id_query

router = APIRouter(prefix="/reports", tags=["Reports & Analytics"])


@router.get("/dashboard", response_model=ResponseEnvelope[DashboardMetricsData])
async def get_dashboard_metrics(
    from_date: Optional[str] = Query(None, alias="from"),
    to_date: Optional[str] = Query(None, alias="to"),
    preset: Optional[str] = Query(None),
):
    now = datetime.now(timezone.utc)
    to_dt = to_date or now.isoformat()
    from_dt = from_date or (now - timedelta(days=30)).isoformat()
    service = ReportService()
    data = await service.get_dashboard_metrics(from_dt, to_dt)
    return ResponseEnvelope.success_response(data=data)


@router.get("/revenue", response_model=ResponseEnvelope[RevenueReportData])
async def get_revenue_report(
    group_by: str = Query("airline", alias="groupBy"),
    from_date: Optional[str] = Query(None, alias="from"),
    to_date: Optional[str] = Query(None, alias="to"),
):
    now = datetime.now(timezone.utc)
    to_dt = to_date or now.isoformat()
    from_dt = from_date or (now - timedelta(days=30)).isoformat()
    service = ReportService()
    data = await service.get_revenue_report(group_by, from_dt, to_dt)
    return ResponseEnvelope.success_response(data=data)


@router.get("/load-factor", response_model=ResponseEnvelope[LoadFactorReportData])
async def get_load_factor_report(
    from_date: Optional[str] = Query(None, alias="from"),
    to_date: Optional[str] = Query(None, alias="to"),
    flight_id: Optional[FlightId] = public_id_query("FLT", "flightId"),
):
    now = datetime.now(timezone.utc)
    to_dt = to_date or now.isoformat()
    from_dt = from_date or (now - timedelta(days=30)).isoformat()
    service = ReportService()
    data = await service.get_load_factor_report(from_dt, to_dt, flight_id=flight_id)
    return ResponseEnvelope.success_response(data=data)


@router.get("/snapshots", response_model=ResponseEnvelope[List[ReportSnapshotItem]])
async def list_report_snapshots(
    snapshot_type: Optional[str] = Query(None, alias="snapshotType"),
    from_date: Optional[str] = Query(None, alias="from"),
    to_date: Optional[str] = Query(None, alias="to"),
    limit: int = Query(20, ge=1, le=100),
):
    service = ReportService()
    data = await service.list_snapshots(
        snapshot_type=snapshot_type,
        from_date=from_date,
        to_date=to_date,
        limit=limit,
    )
    return ResponseEnvelope.success_response(data=data)


@router.post(
    "/snapshots/rebuild",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=ResponseEnvelope[RebuildSnapshotQueuedData],
)
async def rebuild_report_snapshots(req: RebuildSnapshotRequest):
    raise AppException(
        code=ErrorCode.NOT_IMPLEMENTED,
        message="Rebuilding report snapshots is not implemented in Sprint 3.",
        status_code=501,
    )

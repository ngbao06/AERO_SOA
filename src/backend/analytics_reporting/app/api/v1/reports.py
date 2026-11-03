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
from src.backend.shared.envelopes.response import ResponseEnvelope
from src.backend.shared.exceptions import NotImplementedException

router = APIRouter(prefix="/reports", tags=["Reports & Analytics"])


@router.get("/dashboard", response_model=ResponseEnvelope[DashboardMetricsData])
async def get_dashboard_metrics(
    from_date: str = Query(..., alias="from"),
    to_date: str = Query(..., alias="to"),
):
    raise NotImplementedException("MongoDB-backed dashboard metrics are not implemented yet in Sprint 2.")


@router.get("/revenue", response_model=ResponseEnvelope[RevenueReportData])
async def get_revenue_report(
    group_by: str = Query("airline", alias="groupBy"),
    from_date: str = Query(..., alias="from"),
    to_date: str = Query(..., alias="to"),
):
    raise NotImplementedException("MongoDB-backed revenue reporting is not implemented yet in Sprint 2.")


@router.get("/load-factor", response_model=ResponseEnvelope[LoadFactorReportData])
async def get_load_factor_report(
    from_date: str = Query(..., alias="from"),
    to_date: str = Query(..., alias="to"),
    flight_id: Optional[str] = Query(None, alias="flightId"),
):
    raise NotImplementedException("MongoDB-backed load-factor reporting is not implemented yet in Sprint 2.")


@router.get("/snapshots", response_model=ResponseEnvelope[List[ReportSnapshotItem]])
async def list_report_snapshots(
    snapshot_type: Optional[str] = Query(None, alias="snapshotType"),
    limit: int = Query(20, ge=1, le=100),
):
    raise NotImplementedException("Snapshots listing is not implemented yet in Sprint 2.")


@router.post(
    "/snapshots/rebuild",
    status_code=status.HTTP_202_ACCEPTED,
    response_model=ResponseEnvelope[RebuildSnapshotQueuedData],
)
async def rebuild_report_snapshots(req: RebuildSnapshotRequest):
    raise NotImplementedException("Snapshots rebuilding is not implemented yet in Sprint 2.")

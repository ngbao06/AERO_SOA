from fastapi import APIRouter, Depends, Query, status, Request
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from app.core.dependencies import require_admin
from app.services.report_service import ReportService
from app.controllers.report_controller import ReportController
from app.schemas.envelope import APIResponse, error_response
from app.schemas.report import DashboardMetricsResponse, RevenueResponse, LoadFactorResponse, ReportSnapshot, RebuildSnapshotRequest, ReportSnapshotResponse

router = APIRouter(prefix="/reports", tags=["Analytics & Reporting"])

def get_report_controller() -> ReportController:
    service = ReportService()
    return ReportController(service)

@router.get("/dashboard", response_model=APIResponse[DashboardMetricsResponse])
async def get_dashboard(
    request: Request,
    from_date: Optional[datetime] = Query(None, alias="from"),
    to_date: Optional[datetime] = Query(None, alias="to"),
    preset: Optional[str] = Query(None),
    admin=Depends(require_admin),
    controller: ReportController = Depends(get_report_controller)
):
    request_id = request.headers.get("x-request-id")
    now = datetime.now(timezone.utc)
    if preset:
        if preset == "TODAY":
            from_date = now.replace(hour=0, minute=0, second=0, microsecond=0)
            to_date = now
        elif preset == "YESTERDAY":
            from_date = (now - timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
            to_date = from_date.replace(hour=23, minute=59, second=59)
        elif preset == "LAST_WEEK":
            from_date = now - timedelta(days=7)
            to_date = now
        else:
            return error_response(code="VALIDATION_ERROR", message="Invalid preset", request_id=request_id)
    else:
        if not from_date or not to_date:
            return error_response(code="VALIDATION_ERROR", message="Dashboard requires from and to, or preset", request_id=request_id)

    return await controller.get_dashboard(from_date, to_date, request_id)

@router.get("/revenue", response_model=APIResponse[RevenueResponse])
async def get_revenue(
    request: Request,
    from_date: datetime = Query(..., alias="from"),
    to_date: datetime = Query(..., alias="to"),
    group_by: Optional[str] = Query("day", alias="groupBy"),
    admin=Depends(require_admin),
    controller: ReportController = Depends(get_report_controller)
):
    request_id = request.headers.get("x-request-id")
    if group_by not in ["airline", "route", "day"]:
        return error_response(code="VALIDATION_ERROR", message="groupBy must be airline, route, or day", request_id=request_id)
        
    return await controller.get_revenue(from_date, to_date, group_by, request_id)

@router.get("/load-factor", response_model=APIResponse[LoadFactorResponse])
async def get_load_factor(
    request: Request,
    from_date: datetime = Query(..., alias="from"),
    to_date: datetime = Query(..., alias="to"),
    flight_id: Optional[str] = Query(None, alias="flightId"),
    admin=Depends(require_admin),
    controller: ReportController = Depends(get_report_controller)
):
    request_id = request.headers.get("x-request-id")
    return await controller.get_load_factor(from_date, to_date, flight_id, request_id)

@router.get("/snapshots", response_model=APIResponse[ReportSnapshotResponse])
async def get_snapshots(
    request: Request,
    snapshot_type: str = Query(..., alias="snapshotType"),
    from_date: datetime = Query(..., alias="from"),
    to_date: datetime = Query(..., alias="to"),
    admin=Depends(require_admin),
    controller: ReportController = Depends(get_report_controller)
):
    request_id = request.headers.get("x-request-id")
    return await controller.get_snapshots(snapshot_type, from_date, to_date, request_id)

@router.post("/snapshots/rebuild", status_code=status.HTTP_202_ACCEPTED)
async def rebuild_snapshots(
    request: Request,
    dto: RebuildSnapshotRequest,
    admin=Depends(require_admin),
    controller: ReportController = Depends(get_report_controller)
):
    request_id = request.headers.get("x-request-id")
    return await controller.rebuild_snapshots(dto, request_id)

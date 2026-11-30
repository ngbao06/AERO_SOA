from fastapi import APIRouter, Depends, Query, status, HTTPException
from datetime import datetime, timedelta, timezone
from typing import Optional
import uuid

from app.core.dependencies import require_admin, get_request_id
from app.services.report_service import ReportService
from app.controllers.report_controller import ReportController
from app.schemas.envelope import APIResponse
from app.schemas.report import DashboardMetricsResponse, RevenueResponse, LoadFactorResponse, SnapshotListResponse, RebuildSnapshotRequest, RebuildSnapshotResponse
from app.schemas.report import validate_report_range

router = APIRouter(prefix="/reports", tags=["Analytics & Reporting"])


def report_range(start, end):
    try:
        return validate_report_range(start, end)
    except ValueError as error:
        raise HTTPException(400, str(error)) from error

def get_report_controller() -> ReportController:
    service = ReportService()
    return ReportController(service)

@router.get("/dashboard", response_model=APIResponse[DashboardMetricsResponse])
async def get_dashboard(
    from_date: Optional[datetime] = Query(None, alias="from"),
    to_date: Optional[datetime] = Query(None, alias="to"),
    preset: Optional[str] = Query(None),
    admin=Depends(require_admin),
    request_id: str = Depends(get_request_id),
    controller: ReportController = Depends(get_report_controller)
):
    now = datetime.now(timezone.utc)
    if preset:
        if preset == "TODAY":
            from_date = now.replace(hour=0, minute=0, second=0, microsecond=0)
            to_date = now
        elif preset == "YESTERDAY":
            from_date = (now - timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
            to_date = from_date + timedelta(days=1) - timedelta(microseconds=1)
        elif preset == "LAST_WEEK":
            from_date = (now - timedelta(days=7)).replace(hour=0, minute=0, second=0, microsecond=0)
            to_date = now
        else:
            raise HTTPException(status_code=400, detail="Invalid preset. Allowed values: TODAY, YESTERDAY, LAST_WEEK")
    elif not from_date or not to_date:
        raise HTTPException(status_code=400, detail="Either 'from' and 'to' or 'preset' must be provided")
    from_date, to_date = report_range(from_date, to_date)
    return await controller.get_dashboard(from_date, to_date, request_id=request_id)

@router.get("/revenue", response_model=APIResponse[RevenueResponse])
async def get_revenue(
    from_date: datetime = Query(..., alias="from"),
    to_date: datetime = Query(..., alias="to"),
    group_by: Optional[str] = Query("day", alias="groupBy"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, alias="pageSize", ge=1, le=100),
    admin=Depends(require_admin),
    request_id: str = Depends(get_request_id),
    controller: ReportController = Depends(get_report_controller)
):
    if group_by not in ["airline", "route", "day"]:
        raise HTTPException(status_code=400, detail="Invalid groupBy. Allowed values: airline, route, day")
    from_date, to_date = report_range(from_date, to_date)
    return await controller.get_revenue(from_date, to_date, group_by, page, page_size, request_id=request_id)

@router.get("/load-factor", response_model=APIResponse[LoadFactorResponse])
async def get_load_factor(
    from_date: datetime = Query(..., alias="from"),
    to_date: datetime = Query(..., alias="to"),
    flight_id: Optional[str] = Query(None, alias="flightId"),
    admin=Depends(require_admin),
    request_id: str = Depends(get_request_id),
    controller: ReportController = Depends(get_report_controller)
):
    from_date, to_date = report_range(from_date, to_date)
    if flight_id:
        try:
            uuid.UUID(flight_id)
        except ValueError:
            raise HTTPException(status_code=400, detail="Invalid flightId: must be a valid UUID")
    return await controller.get_load_factor(from_date, to_date, flight_id, request_id=request_id)

@router.get("/snapshots", response_model=APIResponse[SnapshotListResponse])
async def get_snapshots(
    snapshot_type: str = Query(..., alias="snapshotType"),
    from_date: datetime = Query(..., alias="from"),
    to_date: datetime = Query(..., alias="to"),
    page: int = Query(1, ge=1),
    page_size: int = Query(50, alias="pageSize", ge=1, le=100),
    admin=Depends(require_admin),
    request_id: str = Depends(get_request_id),
    controller: ReportController = Depends(get_report_controller)
):
    if snapshot_type not in ["DAILY", "WEEKLY", "MONTHLY"]:
        raise HTTPException(status_code=400, detail="Invalid snapshotType. Allowed values: DAILY, WEEKLY, MONTHLY")
    from_date, to_date = report_range(from_date, to_date)
    return await controller.get_snapshots(snapshot_type, from_date, to_date, page, page_size, request_id=request_id)

@router.post("/snapshots/rebuild", response_model=APIResponse[RebuildSnapshotResponse], status_code=status.HTTP_202_ACCEPTED)
async def rebuild_snapshots(
    request: RebuildSnapshotRequest,
    admin=Depends(require_admin),
    request_id: str = Depends(get_request_id),
    controller: ReportController = Depends(get_report_controller)
):
    return await controller.rebuild_snapshots(request, request_id=request_id)


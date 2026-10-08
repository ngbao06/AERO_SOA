from fastapi import APIRouter, Depends, Query, status
from datetime import datetime, timedelta, timezone
from typing import List, Optional

from app.core.dependencies import require_admin
from app.services.report_service import ReportService
from app.controllers.report_controller import ReportController
from app.schemas.envelope import APIResponse
from app.schemas.report import (
    DashboardMetricsResponse, 
    RevenueResponse, 
    LoadFactorResponse, 
    SnapshotListResponse, 
    SnapshotRebuildResponse,
    SnapshotRebuildRequest,
    GroupByEnum,
    SnapshotTypeEnum
)

router = APIRouter(prefix="/reports", tags=["Analytics & Reporting"])

def get_report_controller() -> ReportController:
    service = ReportService()
    return ReportController(service)

@router.get("/dashboard", response_model=APIResponse[DashboardMetricsResponse])
async def get_dashboard(
    from_date: Optional[datetime] = Query(None, alias="from"),
    to_date: Optional[datetime] = Query(None, alias="to"),
    preset: Optional[str] = Query(None),
    admin=Depends(require_admin),
    controller: ReportController = Depends(get_report_controller)
):
    now = datetime.now(timezone.utc)
    if not to_date:
        to_date = now
    if not from_date:
        from_date = now - timedelta(days=30)
        
    return await controller.get_dashboard(from_date, to_date)

@router.get("/revenue", response_model=APIResponse[RevenueResponse])
async def get_revenue(
    from_date: Optional[datetime] = Query(None, alias="from"),
    to_date: Optional[datetime] = Query(None, alias="to"),
    group_by: GroupByEnum = Query(GroupByEnum.day, alias="groupBy"),
    admin=Depends(require_admin),
    controller: ReportController = Depends(get_report_controller)
):
    now = datetime.now(timezone.utc)
    if not to_date:
        to_date = now
    if not from_date:
        from_date = now - timedelta(days=30)
        
    return await controller.get_revenue(from_date, to_date, group_by.value)

@router.get("/load-factor", response_model=APIResponse[LoadFactorResponse])
async def get_load_factor(
    from_date: Optional[datetime] = Query(None, alias="from"),
    to_date: Optional[datetime] = Query(None, alias="to"),
    flight_id: Optional[str] = Query(None, alias="flightId"),
    admin=Depends(require_admin),
    controller: ReportController = Depends(get_report_controller)
):
    now = datetime.now(timezone.utc)
    if not to_date:
        to_date = now
    if not from_date:
        from_date = now - timedelta(days=30)
        
    return await controller.get_load_factor(from_date, to_date, flight_id)

@router.get("/snapshots", response_model=APIResponse[SnapshotListResponse])
async def get_snapshots(
    snapshot_type: Optional[SnapshotTypeEnum] = Query(None, alias="snapshotType"),
    from_date: Optional[datetime] = Query(None, alias="from"),
    to_date: Optional[datetime] = Query(None, alias="to"),
    admin=Depends(require_admin),
    controller: ReportController = Depends(get_report_controller)
):
    now = datetime.now(timezone.utc)
    if not to_date:
        to_date = now
    if not from_date:
        from_date = now - timedelta(days=30)
        
    return await controller.get_snapshots(from_date, to_date, snapshot_type.value if snapshot_type else None)

@router.post("/snapshots/rebuild", response_model=APIResponse[SnapshotRebuildResponse], status_code=status.HTTP_202_ACCEPTED)
async def rebuild_snapshots(
    dto: SnapshotRebuildRequest,
    admin=Depends(require_admin),
    controller: ReportController = Depends(get_report_controller)
):
    return await controller.rebuild_snapshots(dto.snapshotType.value, dto.from_date, dto.to_date)

from datetime import datetime
from typing import Optional

from app.services.report_service import ReportService
from app.schemas.report import RebuildSnapshotRequest

class ReportController:
    def __init__(self, service: ReportService):
        self.service = service

    async def get_dashboard(self, from_date: datetime, to_date: datetime):
        return await self.service.get_dashboard(from_date, to_date)

    async def get_revenue(self, from_date: datetime, to_date: datetime, group_by: Optional[str] = "day", page=1, page_size=50):
        return await self.service.get_revenue(from_date, to_date, group_by, page, page_size)

    async def get_load_factor(self, from_date: datetime, to_date: datetime, flight_id: Optional[str] = None):
        return await self.service.get_load_factor(from_date, to_date, flight_id)

    async def get_snapshots(self, snapshot_type: str, from_date: datetime, to_date: datetime, page=1, page_size=50):
        return await self.service.get_snapshots(snapshot_type, from_date, to_date, page, page_size)

    async def rebuild_snapshots(self, request: RebuildSnapshotRequest):
        return await self.service.rebuild_snapshots(request)

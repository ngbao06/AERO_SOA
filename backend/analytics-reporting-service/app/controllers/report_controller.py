from datetime import datetime
from typing import Optional

from app.services.report_service import ReportService

class ReportController:
    def __init__(self, service: ReportService):
        self.service = service

    async def get_dashboard(self, from_date: datetime, to_date: datetime):
        return await self.service.get_dashboard(from_date, to_date)

    async def get_revenue(self, from_date: datetime, to_date: datetime, group_by: str):
        return await self.service.get_revenue(from_date, to_date, group_by)

    async def get_load_factor(self, from_date: datetime, to_date: datetime, flight_id: str):
        return await self.service.get_load_factor(from_date, to_date, flight_id)

    async def get_snapshots(self, from_date: datetime, to_date: datetime, snapshot_type: str):
        return await self.service.get_snapshots(from_date, to_date, snapshot_type)

    async def rebuild_snapshots(self, snapshot_type: str, from_date: datetime, to_date: datetime):
        return await self.service.rebuild_snapshot(snapshot_type, from_date, to_date)

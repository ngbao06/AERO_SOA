from datetime import datetime, timezone
from typing import Optional
import uuid
from app.repositories.mongo.report_repository import ReportRepository
from app.schemas.envelope import APIResponse, success_response
from app.schemas.report import RebuildSnapshotRequest

class ReportService:
    def __init__(self):
        self.repo = ReportRepository()

    async def get_dashboard(self, from_date: datetime, to_date: datetime) -> APIResponse:
        metrics = await self.repo.get_dashboard_metrics(from_date, to_date)
        return success_response(
            data={
                "period": {
                    "from": from_date.isoformat(),
                    "to": to_date.isoformat()
                },
                "metrics": metrics
            }
        )

    async def get_revenue(self, from_date: datetime, to_date: datetime, group_by: Optional[str] = "day") -> APIResponse:
        revenue_data = await self.repo.get_revenue_by_date(from_date, to_date, group_by)
        return success_response(
            message="Revenue report retrieved successfully",
            data={
                "groupBy": group_by,
                "items": revenue_data,
                "from": from_date.isoformat(),
                "to": to_date.isoformat()
            }
        )

    async def get_load_factor(self, from_date: datetime, to_date: datetime, flight_id: Optional[str] = None) -> APIResponse:
        # Get load factors for flights
        sold_seats, total_seats = await self.repo.get_load_factor(from_date, to_date, flight_id)
        
        load_factor = 0.0
        if total_seats > 0:
            load_factor = sold_seats / total_seats
            
        data = {
            "soldSeats": sold_seats,
            "totalSeats": total_seats,
            "loadFactor": load_factor,
            "from": from_date.isoformat(),
            "to": to_date.isoformat()
        }
        if flight_id:
            data["flightId"] = flight_id
            
        return success_response(
            message="Load factor report retrieved successfully",
            data=data
        )
        
    async def get_snapshots(self, snapshot_type: str, from_date: datetime, to_date: datetime) -> APIResponse:
        snapshots = await self.repo.get_snapshots(snapshot_type, from_date, to_date)
        formatted_snapshots = []
        for s in snapshots:
            formatted_snapshots.append({
                "snapshotType": s.get("snapshot_type", snapshot_type),
                "periodStart": s.get("period_start", "").isoformat() if isinstance(s.get("period_start"), datetime) else s.get("period_start"),
                "periodEnd": s.get("period_end", "").isoformat() if isinstance(s.get("period_end"), datetime) else s.get("period_end"),
                "generatedAt": s.get("created_at", "").isoformat() if isinstance(s.get("created_at"), datetime) else s.get("created_at"),
                "metrics": s.get("data", {})
            })
        return success_response(
            message="Report snapshots retrieved successfully",
            data={"items": formatted_snapshots}
        )
        
    async def rebuild_snapshots(self, request: RebuildSnapshotRequest) -> APIResponse:
        # Mocking the async queue mechanism
        job_id = str(uuid.uuid4())
        
        return success_response(
            message="Report rebuild queued",
            data={
                "jobId": job_id,
                "status": "QUEUED"
            }
        )

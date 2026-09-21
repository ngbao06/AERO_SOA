from datetime import datetime, timezone
import uuid
from app.repositories.mongo.report_repository import ReportRepository
from app.schemas.envelope import APIResponse, success_response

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

    async def get_revenue(self, from_date: datetime, to_date: datetime) -> APIResponse:
        revenue_data = await self.repo.get_revenue_by_date(from_date, to_date)
        return success_response(
            data={
                "period": {
                    "from": from_date.isoformat(),
                    "to": to_date.isoformat()
                },
                "revenue_data": revenue_data
            }
        )

    async def get_load_factor(self, from_date: datetime, to_date: datetime) -> APIResponse:
        load_factors = await self.repo.get_load_factor(from_date, to_date)
        return success_response(
            data={
                "period": {
                    "from": from_date.isoformat(),
                    "to": to_date.isoformat()
                },
                "load_factors": load_factors
            }
        )
        
    async def get_snapshots(self, from_date: datetime, to_date: datetime) -> APIResponse:
        snapshots = await self.repo.get_snapshots(from_date, to_date)
        # Convert ObjectId to string
        for s in snapshots:
            s["_id"] = str(s["_id"])
        return success_response(data=snapshots)
        
    async def rebuild_snapshot(self) -> APIResponse:
        # In a real scenario, this would aggregate everything from the beginning of time
        # or for the current month and save it to the snapshots collection.
        # For this implementation, we will just take a snapshot of the current state of today.
        
        now = datetime.now(timezone.utc)
        start_of_day = now.replace(hour=0, minute=0, second=0, microsecond=0)
        end_of_day = now.replace(hour=23, minute=59, second=59, microsecond=999999)
        
        metrics = await self.repo.get_dashboard_metrics(start_of_day, end_of_day)
        
        snapshot = {
            "id": str(uuid.uuid4()),
            "snapshot_type": "DAILY",
            "period_start": start_of_day,
            "period_end": end_of_day,
            "data": metrics
        }
        
        await self.repo.save_snapshot(snapshot)
        snapshot["_id"] = str(snapshot.get("_id", "")) # Avoid ObjectId serialization issue
        return success_response(
            message="Snapshot rebuilt successfully",
            data=snapshot
        )

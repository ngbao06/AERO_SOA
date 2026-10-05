from datetime import datetime, timezone
import uuid
import asyncio
from app.repositories.mongo.report_repository import ReportRepository
from app.schemas.envelope import APIResponse, success_response

class ReportService:
    def __init__(self):
        self.repo = ReportRepository()

    async def get_dashboard(self, from_date: datetime, to_date: datetime, request_id: str = None) -> APIResponse:
        metrics = await self.repo.get_dashboard_metrics(from_date, to_date)
        return success_response(
            data={
                "period": {
                    "from": from_date.isoformat(),
                    "to": to_date.isoformat()
                },
                "metrics": metrics
            },
            request_id=request_id
        )

    async def get_revenue(self, from_date: datetime, to_date: datetime, group_by: str, request_id: str = None) -> APIResponse:
        revenue_data = await self.repo.get_revenue_by_date(from_date, to_date, group_by)
        return success_response(
            data={
                "groupBy": group_by,
                "items": revenue_data,
                "from": from_date.isoformat(),
                "to": to_date.isoformat()
            },
            request_id=request_id
        )

    async def get_load_factor(self, from_date: datetime, to_date: datetime, flight_id: str = None, request_id: str = None) -> APIResponse:
        load_factors = await self.repo.get_load_factor(from_date, to_date, flight_id)
        
        # Calculate summary load factor
        total_seats = sum([f.get("total_seats", 0) for f in load_factors])
        sold_seats = sum([f.get("sold_seats", 0) for f in load_factors])
        load_factor = float(sold_seats) / total_seats if total_seats > 0 else 0.0

        return success_response(
            data={
                "soldSeats": sold_seats,
                "totalSeats": total_seats,
                "loadFactor": load_factor,
                "from": from_date.isoformat(),
                "to": to_date.isoformat(),
                "flightId": flight_id
            },
            request_id=request_id
        )
        
    async def get_snapshots(self, snapshot_type: str, from_date: datetime, to_date: datetime, request_id: str = None) -> APIResponse:
        snapshots = await self.repo.get_snapshots(snapshot_type, from_date, to_date)
        formatted_snapshots = []
        for s in snapshots:
            formatted_snapshots.append({
                "snapshotType": s.get("snapshot_type", snapshot_type),
                "periodStart": s.get("period_start", from_date),
                "periodEnd": s.get("period_end", to_date),
                "generatedAt": s.get("created_at", datetime.now(timezone.utc)),
                "metrics": s.get("data", {})
            })
        return success_response(data={"items": formatted_snapshots}, request_id=request_id)
        
    async def rebuild_snapshot(self, dto, request_id: str = None) -> APIResponse:
        job_id = str(uuid.uuid4())
        
        # Launch background task
        asyncio.create_task(self._process_rebuild(dto))
        
        return success_response(
            message="Report rebuild queued",
            data={
                "jobId": job_id,
                "status": "QUEUED"
            },
            request_id=request_id
        )
        
    async def _process_rebuild(self, dto):
        try:
            metrics = await self.repo.get_dashboard_metrics(dto.from_date, dto.to_date)
            now = datetime.now(timezone.utc)
            
            snapshot = {
                "id": str(uuid.uuid4()),
                "snapshot_type": dto.snapshotType,
                "period_start": dto.from_date,
                "period_end": dto.to_date,
                "data": metrics,
                "created_at": now
            }
            
            await self.repo.save_snapshot(snapshot)
        except Exception as e:
            print(f"Error rebuilding snapshot: {e}")

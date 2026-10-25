from datetime import datetime, timedelta
from typing import Optional
import httpx
from fastapi import HTTPException
from aio_pika.exceptions import AMQPException
from app.messaging.connection import rabbitmq
from app.repositories.mongo.report_repository import ReportRepository, ReportDimensionUnavailable, utc_datetime
from app.schemas.envelope import APIResponse, PaginationMeta, success_response
from app.schemas.report import RebuildSnapshotRequest
from app.core.config import settings


class ProjectionPending(RuntimeError):
    """An accepted event awaits its booking or flight metadata."""

class ReportService:
    def __init__(self):
        self.repo = ReportRepository()

    async def ingest_event(self, envelope):
        event = await self.repo.store_event(envelope)
        if event["state"] == "done":
            return True
        version = await self.repo.next_projection_version()
        if event["event_type"] == "PaymentCompleted":
            await self.repo.project_revenue(event["date"], version)
        else:
            flight_id = event["flight_id"]
            if event["event_type"] == "TicketIssued":
                flight_id = await self.repo.booking_flight(event["booking_id"])
            if not flight_id:
                await self.repo.defer_event(event["_id"])
                raise ProjectionPending("BookingCreated has not arrived yet")
            metadata = await self.repo.flight_metadata(flight_id)
            if metadata is None:
                try:
                    async with httpx.AsyncClient(timeout=3) as client:
                        response = await client.get(f"{settings.FLIGHT_CATALOG_URL}/api/v1/flights/{flight_id}")
                        response.raise_for_status()
                        data = response.json()["data"]
                        from app.schemas.report import FlightOccupancy
                        from datetime import timezone
                        metadata = FlightOccupancy(
                            id=flight_id, flight_id=flight_id, departure_time=data["departureTime"],
                            total_seats=data["plane"]["maxSeats"], status=data["status"],
                            updated_at=datetime.now(timezone.utc),
                        ).model_dump()
                except (httpx.HTTPError, KeyError, ValueError, TypeError) as error:
                    await self.repo.defer_event(event["_id"])
                    raise ProjectionPending("Flight metadata is unavailable") from error
            await self.repo.project_occupancy(flight_id, metadata, version)
            if event["event_type"] == "BookingCreated":
                await self.repo.wake_booking_events(event["booking_id"])
        await self.repo.complete_event(event["_id"])
        return True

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

    async def get_revenue(self, from_date: datetime, to_date: datetime, group_by: Optional[str] = "day", page=1, page_size=50) -> APIResponse:
        try:
            revenue_data, total = await self.repo.get_revenue_by_date(from_date, to_date, group_by, page, page_size)
        except ReportDimensionUnavailable as error:
            raise HTTPException(status_code=503, detail=str(error)) from error
        return success_response(
            message="Revenue report retrieved successfully",
            data={
                "groupBy": group_by,
                "items": revenue_data,
                "pagination": PaginationMeta(page=page, pageSize=page_size, total=total,
                                             totalPages=(total + page_size - 1) // page_size),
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
        
    async def get_snapshots(self, snapshot_type: str, from_date: datetime, to_date: datetime, page=1, page_size=50) -> APIResponse:
        snapshots, total = await self.repo.get_snapshots(snapshot_type, from_date, to_date, page, page_size)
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
            data={"items": formatted_snapshots,
                  "pagination": PaginationMeta(page=page, pageSize=page_size, total=total,
                                               totalPages=(total + page_size - 1) // page_size)}
        )
        
    async def rebuild_snapshots(self, request: RebuildSnapshotRequest) -> APIResponse:
        try:
            job_id = await rabbitmq.enqueue_snapshot_rebuild(request.model_dump(mode="json", by_alias=True))
        except (AMQPException, ConnectionError, OSError, TimeoutError) as error:
            raise HTTPException(status_code=503, detail="Snapshot rebuild queue is unavailable.") from error
        
        return success_response(
            message="Report rebuild queued",
            data={
                "jobId": job_id,
                "status": "QUEUED"
            }
        )

    async def rebuild_snapshot_periods(self, request: RebuildSnapshotRequest) -> int:
        """Rebuild existing report_snapshots from existing read models, in UTC."""
        start, end = utc_datetime(request.from_), utc_datetime(request.to)
        count = 0
        while start <= end:
            midnight = start.replace(hour=0, minute=0, second=0, microsecond=0)
            if request.snapshotType == "DAILY":
                boundary = midnight + timedelta(days=1)
            elif request.snapshotType == "WEEKLY":
                boundary = midnight + timedelta(days=7 - midnight.weekday())
            else:
                boundary = (
                    midnight.replace(year=midnight.year + 1, month=1, day=1)
                    if midnight.month == 12 else midnight.replace(month=midnight.month + 1, day=1)
                )
            period_end = min(end, boundary - timedelta(microseconds=1))
            metrics = await self.repo.get_dashboard_metrics(start, period_end)
            await self.repo.save_snapshot({
                "snapshot_type": request.snapshotType,
                "period_start": start,
                "period_end": period_end,
                "data": metrics,
            })
            count += 1
            start = boundary
        return count

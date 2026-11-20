import json
from collections import defaultdict
from decimal import Decimal
from datetime import datetime, timedelta
from typing import Optional
import httpx
from fastapi import HTTPException
from aio_pika.exceptions import AMQPException
from app.messaging.connection import rabbitmq
from app.repositories.mongo.report_repository import ReportRepository, utc_datetime, money_string
from app.schemas.envelope import APIResponse, PaginationMeta, success_response
from app.schemas.report import RebuildSnapshotRequest
from app.core.config import settings


class ProjectionPending(RuntimeError):
    """An accepted event awaits its booking or flight metadata."""

class ReportService:
    def __init__(self):
        self.repo = ReportRepository()

    async def project_payment_route(self, event):
        """Revenue remains available while a payment awaits booking/route metadata."""
        flight_id = await self.repo.booking_flight(event["booking_id"])
        if not flight_id:
            await self.repo.defer_route_event(event["_id"])
            return False
        metadata = await self.repo.flight_dimensions(flight_id)
        route_key = metadata.get("route_key") if metadata else None
        airline_code = metadata.get("airline_code") if metadata else None
        if not route_key or not airline_code:
            occupancy = await self.repo.flight_metadata(flight_id)
            route_key = route_key or (occupancy.get("route_key") if occupancy else None)
            airline_code = airline_code or (occupancy.get("airline_code") if occupancy else None)
        if not route_key or not airline_code:
            try:
                async with httpx.AsyncClient(timeout=3) as client:
                    response = await client.get(f"{settings.FLIGHT_CATALOG_URL}/api/v1/flights/{flight_id}")
                    response.raise_for_status()
                    data = response.json()["data"]
                departure = data["departureAirport"]["iataCode"]
                arrival = data["arrivalAirport"]["iataCode"]
                airline_code = data["airline"]["code"]
                if not all(isinstance(code, str) and len(code) == 3 and code.isascii()
                           and code.isalpha() and code.isupper() for code in (departure, arrival)):
                    raise ValueError("Flight route requires valid IATA codes")
                if not isinstance(airline_code, str) or not 2 <= len(airline_code) <= 3 or not airline_code.isalnum() or not airline_code.isupper():
                    raise ValueError("Flight airline requires a valid code")
                route_key = f"{departure}-{arrival}"
                occupancy = await self.repo.flight_metadata(flight_id)
                if occupancy is None:
                    from app.schemas.report import FlightOccupancy
                    from datetime import timezone
                    occupancy = FlightOccupancy(
                        id=flight_id, flight_id=flight_id, departure_time=data["departureTime"],
                        total_seats=data["plane"]["maxSeats"], status=data["status"],
                        updated_at=datetime.now(timezone.utc),
                    ).model_dump()
                    await self.repo.project_occupancy(
                        flight_id, occupancy, await self.repo.next_projection_version())
                await self.repo.save_flight_dimensions(flight_id, route_key, airline_code)
            except (httpx.HTTPError, KeyError, ValueError, TypeError):
                await self.repo.defer_route_event(event["_id"])
                return False
        await self.repo.attach_flight_route(flight_id, route_key)
        await self.repo.attach_payment_dimensions(event["_id"], route_key, airline_code)
        await self.repo.project_route(route_key, await self.repo.next_projection_version())
        await self.repo.complete_route_event(event["_id"])
        return True

    async def _ensure_flight_metadata(self, flight_id: str, event_id: str):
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
                await self.repo.defer_event(event_id)
                raise ProjectionPending("Flight metadata is unavailable") from error
        return metadata

    async def ingest_event(self, envelope):
        event = await self.repo.store_event(envelope)
        if event["state"] == "done":
            return True
        if event["event_type"] == "FlightCreated":
            payload = event["payload"]
            if all(payload.get(key) for key in ("airlineCode", "departureIata", "arrivalIata")):
                route_key = f"{payload['departureIata']}-{payload['arrivalIata']}"
                await self.repo.save_flight_dimensions(event["flight_id"], route_key, payload["airlineCode"])
                await self.repo.attach_flight_route(event["flight_id"], route_key)
            await self.repo.complete_event(event["_id"])
            return True
        version = await self.repo.next_projection_version()
        if event["event_type"] in ("PaymentCompleted", "PaymentRefunded"):
            await self.repo.project_revenue(event["date"], version)
            await self.project_payment_route(event)
            if event["event_type"] == "PaymentRefunded" and event.get("booking_id"):
                flight_id = await self.repo.booking_flight(event["booking_id"])
                if not flight_id:
                    await self.repo.defer_event(event["_id"])
                    raise ProjectionPending("BookingCreated has not arrived yet for occupancy reversal")
                metadata = await self._ensure_flight_metadata(flight_id, event["_id"])
                await self.repo.project_occupancy(flight_id, metadata, await self.repo.next_projection_version())
        else:
            flight_id = event["flight_id"]
            if event["event_type"] in ("TicketIssued", "BookingCancelled", "BookingExpired") and not flight_id:
                flight_id = await self.repo.booking_flight(event["booking_id"])
            if not flight_id:
                await self.repo.defer_event(event["_id"])
                raise ProjectionPending("BookingCreated has not arrived yet")
            metadata = await self._ensure_flight_metadata(flight_id, event["_id"])
            await self.repo.project_occupancy(flight_id, metadata, version)
            if event["event_type"] == "BookingCreated":
                await self.repo.wake_booking_events(event["booking_id"])
        await self.repo.complete_event(event["_id"])
        return True

    async def get_dashboard(self, from_date: datetime, to_date: datetime, request_id: Optional[str] = None) -> APIResponse:
        metrics = await self.repo.get_dashboard_metrics(from_date, to_date)
        return success_response(
            data={
                "period": {
                    "from": from_date.isoformat(),
                    "to": to_date.isoformat()
                },
                "metrics": metrics
            },
            request_id=request_id,
        )

    async def get_revenue(self, from_date: datetime, to_date: datetime, group_by: Optional[str] = "day", page=1, page_size=50, request_id: Optional[str] = None) -> APIResponse:
        revenue_data, total = await self.repo.get_revenue_by_date(from_date, to_date, group_by, page, page_size)
        return success_response(
            message="Revenue report retrieved successfully",
            data={
                "groupBy": group_by,
                "items": revenue_data,
                "pagination": PaginationMeta(page=page, pageSize=page_size, total=total,
                                             totalPages=(total + page_size - 1) // page_size),
                "from": from_date.isoformat(),
                "to": to_date.isoformat()
            },
            request_id=request_id,
        )

    async def get_load_factor(self, from_date: datetime, to_date: datetime, flight_id: Optional[str] = None, request_id: Optional[str] = None) -> APIResponse:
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
            data=data,
            request_id=request_id,
        )
        
    async def get_snapshots(self, snapshot_type: str, from_date: datetime, to_date: datetime, page=1, page_size=50, request_id: Optional[str] = None) -> APIResponse:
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
                                               totalPages=(total + page_size - 1) // page_size)},
            request_id=request_id,
        )
        
    async def rebuild_snapshots(self, request: RebuildSnapshotRequest, request_id: Optional[str] = None) -> APIResponse:
        try:
            job_id = await rabbitmq.enqueue_snapshot_rebuild(request.model_dump(mode="json", by_alias=True))
        except (AMQPException, ConnectionError, OSError, TimeoutError) as error:
            raise HTTPException(status_code=503, detail="Snapshot rebuild queue is unavailable.") from error
        
        return success_response(
            message="Report rebuild queued",
            data={
                "jobId": job_id,
                "status": "QUEUED"
            },
            request_id=request_id,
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


async def verify_read_models(db):
    # Independent reference calculation: no projector aggregation pipelines.
    events, models = await ReportRepository(db).projection_audit_data()
    revenue = defaultdict(lambda: [Decimal(0), 0])
    routes = defaultdict(lambda: [Decimal(0), 0])
    tickets = defaultdict(set)
    bookings, payments, issued, reversed_bookings = {}, [], [], set()
    pending = 0
    for event in events:
        pending += event.get("state") != "done"
        if event["event_type"] == "BookingCreated":
            bookings[event["booking_id"]] = event["flight_id"]
        elif event["event_type"] in ("PaymentCompleted", "PaymentRefunded"):
            payments.append(event)
            sign = -1 if event["event_type"] == "PaymentRefunded" else 1
            revenue[event["date"]][0] += sign * Decimal(event["payload"]["amount"])
            revenue[event["date"]][1] += sign
            if event["event_type"] == "PaymentRefunded" and event.get("booking_id"):
                reversed_bookings.add(event["booking_id"])
        elif event["event_type"] in ("BookingCancelled", "BookingExpired") and event.get("booking_id"):
            reversed_bookings.add(event["booking_id"])
        elif event["event_type"] == "TicketIssued":
            issued.append(event)
    flights = {row["flight_id"]: row for row in models["flight_occupancy"]}
    unresolved_tickets = 0
    for event in issued:
        if event["booking_id"] in reversed_bookings:
            continue
        flight_id = bookings.get(event["booking_id"])
        if not flight_id:
            unresolved_tickets += 1
            continue
        tickets[flight_id].update(ticket["ticketId"] for ticket in event["payload"]["tickets"])
    unresolved_routes = 0
    for event in payments:
        route = flights.get(bookings.get(event["booking_id"]), {}).get("route_key")
        if not route:
            unresolved_routes += 1
            continue
        sign = -1 if event["event_type"] == "PaymentRefunded" else 1
        routes[route][0] += sign * Decimal(event["payload"]["amount"])
        routes[route][1] += sign
    differences = []
    for name, key, actual, expected in _audit_comparisons(models, revenue, routes, tickets, flights):
        if actual != expected:
            differences.append({"collection": name, "key": key, "actual": actual, "expected": expected})
    return {"consistent": not differences, "differences": differences,
            "complete": not differences and pending == 0 and unresolved_routes == 0 and unresolved_tickets == 0,
            "pending_events": pending, "payments_without_route": unresolved_routes,
            "tickets_without_booking": unresolved_tickets,
            "coverage": "local event journal plus preserved historical baselines; no cross-service DB access"}


def _audit_comparisons(models, revenue, routes, tickets, flights):
    rows = []
    for collection, key_field, ledger, count_field in (
        ("daily_revenue", "date", revenue, "successful_bookings"),
        ("route_popularity", "route_key", routes, "bookings_count"),
    ):
        documents = {doc[key_field]: doc for doc in models[collection]}
        for key in documents.keys() | ledger.keys():
            doc = documents.get(key, {})
            amount, count = ledger.get(key, (Decimal(0), 0))
            baseline_amount = doc.get("baseline_revenue", doc.get("total_revenue", 0))
            baseline_count = doc.get("baseline_bookings", doc.get(count_field, 0))
            actual = {"revenue": money_string(doc.get("total_revenue", 0)), "bookings": doc.get(count_field, 0)}
            expected = {"revenue": money_string(Decimal(money_string(baseline_amount)) + amount),
                        "bookings": baseline_count + count}
            rows.append((collection, key, actual, expected))
    for flight_id in flights.keys() | tickets.keys():
        doc = flights.get(flight_id, {})
        actual = {"sold_seats": doc.get("sold_seats", 0)}
        expected = {"sold_seats": doc.get("baseline_sold_seats", doc.get("sold_seats", 0)) + len(tickets[flight_id])}
        rows.append(("flight_occupancy", flight_id, actual, expected))
    return rows


async def repair_read_models(db):
    """Recompute known journal dimensions; retain seed baselines and pending events."""
    repo, service = ReportRepository(db), ReportService()
    service.repo = repo
    events, models = await repo.projection_audit_data()
    payments = [event for event in events if event["event_type"] in ("PaymentCompleted", "PaymentRefunded")]
    for day in {event["date"] for event in payments}:
        await repo.project_revenue(day, await repo.next_projection_version())
    for metadata in models["flight_occupancy"]:
        await repo.project_occupancy(metadata["flight_id"], metadata, await repo.next_projection_version())
    for event in payments:
        await service.project_payment_route(event)
    for route in {row["route_key"] for row in models["route_popularity"]}:
        await repo.project_route(route, await repo.next_projection_version())


async def benchmark_dashboard(args):
    import math
    import os
    from time import perf_counter

    token = os.environ.get("ANALYTICS_TEST_ADMIN_TOKEN")
    if not token:
        raise SystemExit("Set ANALYTICS_TEST_ADMIN_TOKEN to a real Identity-issued ADMIN access token")
    timings = []
    async with httpx.AsyncClient(base_url=args.url, timeout=10,
                                headers={"Authorization": f"Bearer {token}"}) as client:
        for _ in range(args.requests + 1):
            start = perf_counter()
            response = await client.get("/api/v1/reports/dashboard", params={"from": args.from_date, "to": args.to_date})
            response.raise_for_status()
            if not response.json().get("success"):
                raise SystemExit("Dashboard returned an unsuccessful response")
            timings.append((perf_counter() - start) * 1000)
    timings = sorted(timings[1:])  # One warm-up request is excluded.
    p95 = timings[math.ceil(len(timings) * 0.95) - 1]
    print(json.dumps({"requests": len(timings), "p95_ms": round(p95, 2),
                      "max_ms": round(max(timings), 2), "target_ms": 1000, "passed": p95 < 1000}, indent=2))
    return 0 if p95 < 1000 else 1


async def main(args):
    from app.core.database import connect_to_mongo, close_mongo_connection, get_database

    if args.benchmark_url:
        return await benchmark_dashboard(args)
    try:
        await connect_to_mongo()
        if args.repair:
            await repair_read_models(get_database())
        report = await verify_read_models(get_database())
        print(json.dumps(report, indent=2))
        return 0 if report["consistent"] else 1
    finally:
        await close_mongo_connection()


if __name__ == "__main__":
    import argparse
    import asyncio
    import sys

    parser = argparse.ArgumentParser(description="Verify/repair Analytics read models or benchmark dashboard HTTP")
    parser.add_argument("--repair", action="store_true", help="Recompute projections; pause publishers first")
    parser.add_argument("--benchmark-url", dest="benchmark_url")
    parser.add_argument("--from", dest="from_date")
    parser.add_argument("--to", dest="to_date")
    parser.add_argument("--requests", type=int, default=50)
    args = parser.parse_args()
    args.url = args.benchmark_url
    if args.requests < 1:
        parser.error("--requests must be positive")
    if args.benchmark_url and (not args.from_date or not args.to_date or args.repair):
        parser.error("Benchmark requires --from and --to and cannot use --repair")
    sys.exit(asyncio.run(main(args)))

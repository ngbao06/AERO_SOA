from datetime import datetime, timezone
from decimal import Decimal
import json
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch
import uuid

import httpx
import pytest

from app.core.config import settings
from app.main import app
from app.messaging import consumer
from app.middlewares.auth_middleware import AuthMiddleware, AuthUser
from app.repositories.mongo.report_repository import ReportRepository
from app.schemas.envelope import EventEnvelope
from app.services.report_service import ReportService


@pytest.mark.asyncio
async def test_reports_propagate_x_request_id_and_pagination_and_total_revenue(monkeypatch):
    async def fake_verify(self, authorization, request_id):
        return AuthUser(uuid.uuid4(), ["ADMIN"])

    monkeypatch.setattr(AuthMiddleware, "verify_bearer", fake_verify)

    mock_repo = MagicMock(spec=ReportRepository)
    mock_repo.get_dashboard_metrics = AsyncMock(
        return_value={
            "totalRevenue": "1250000.00",
            "successfulBookings": 5,
            "soldSeats": 10,
            "totalSeats": 180,
            "loadFactor": 0.06,
        }
    )
    mock_repo.get_revenue_by_date = AsyncMock(
        return_value=([{"key": "2027-07-20", "revenue": "1250000.00", "bookingCount": 5}], 1)
    )
    mock_repo.get_load_factor = AsyncMock(return_value=(10, 180))
    mock_repo.get_snapshots = AsyncMock(
        return_value=(
            [
                {
                    "snapshot_type": "DAILY",
                    "period_start": datetime(2027, 7, 20, tzinfo=timezone.utc),
                    "period_end": datetime(2027, 7, 20, 23, 59, tzinfo=timezone.utc),
                    "created_at": datetime(2027, 7, 20, 12, 0, tzinfo=timezone.utc),
                    "data": {"totalRevenue": "1250000.00", "successfulBookings": 5, "loadFactor": 0.06},
                }
            ],
            1,
        )
    )

    service = ReportService()
    service.repo = mock_repo

    req_id = str(uuid.uuid4())
    with patch("app.api.v1.reports.ReportService", return_value=service):
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=app),
            base_url="http://analytics.test",
            headers={"Authorization": "Bearer test-admin", "X-Request-Id": req_id},
        ) as client:
            dash = await client.get("/api/v1/reports/dashboard", params={"from": "2027-07-20T00:00:00Z", "to": "2027-07-21T00:00:00Z"})
            rev = await client.get("/api/v1/reports/revenue", params={"from": "2027-07-20T00:00:00Z", "to": "2027-07-21T00:00:00Z", "groupBy": "day", "page": 1, "pageSize": 25})
            snaps = await client.get("/api/v1/reports/snapshots", params={"snapshotType": "DAILY", "from": "2027-07-20T00:00:00Z", "to": "2027-07-21T00:00:00Z", "page": 1, "pageSize": 10})
            lf = await client.get("/api/v1/reports/load-factor", params={"from": "2027-07-20T00:00:00Z", "to": "2027-07-21T00:00:00Z"})

    for res in (dash, rev, snaps, lf):
        assert res.status_code == 200
        assert res.json()["requestId"] == req_id
        assert res.headers["x-request-id"] == req_id

    assert rev.json()["data"]["pagination"] == {"page": 1, "pageSize": 25, "total": 1, "totalPages": 1}
    assert snaps.json()["data"]["items"][0]["metrics"]["totalRevenue"] == "1250000.00"
    assert snaps.json()["data"]["pagination"] == {"page": 1, "pageSize": 10, "total": 1, "totalPages": 1}


@pytest.mark.asyncio
async def test_cancellation_and_refund_events_recompute_occupancy_idempotently():
    booking_id = str(uuid.uuid4())
    flight_id = str(uuid.uuid4())

    mock_repo = MagicMock(spec=ReportRepository)
    mock_repo.next_projection_version = AsyncMock(side_effect=[1, 2, 3])
    mock_repo.project_revenue = AsyncMock()
    mock_repo.booking_flight = AsyncMock(return_value=flight_id)
    mock_repo.flight_metadata = AsyncMock(
        return_value={
            "flight_id": flight_id,
            "departure_time": datetime.now(timezone.utc),
            "total_seats": 180,
            "status": "SCHEDULED",
        }
    )
    mock_repo.project_occupancy = AsyncMock()
    mock_repo.complete_event = AsyncMock()

    cancel_evt = EventEnvelope.model_validate(
        {
            "eventId": str(uuid.uuid4()),
            "eventType": "BookingCancelled",
            "eventVersion": 1,
            "occurredAt": datetime.now(timezone.utc).isoformat(),
            "producer": "booking-seat-service",
            "sagaId": str(uuid.uuid4()),
            "correlationId": str(uuid.uuid4()),
            "causationId": str(uuid.uuid4()),
            "payload": {"bookingId": booking_id, "reason": "USER_CANCELLED"},
        }
    )

    mock_repo.store_event = AsyncMock(
        side_effect=[
            {"_id": str(cancel_evt.eventId), "event_type": "BookingCancelled", "booking_id": booking_id, "flight_id": None, "state": "pending"},
            {"_id": str(cancel_evt.eventId), "event_type": "BookingCancelled", "booking_id": booking_id, "flight_id": None, "state": "done"},
        ]
    )

    service = ReportService()
    service.repo = mock_repo
    service.project_payment_route = AsyncMock()

    await service.ingest_event(cancel_evt)
    # Duplicate delivery must not recompute or decrement twice
    await service.ingest_event(cancel_evt)

    mock_repo.project_occupancy.assert_awaited_once()
    mock_repo.complete_event.assert_awaited_once_with(str(cancel_evt.eventId))


@pytest.mark.asyncio
async def test_consumer_accepts_booking_cancelled_and_expired_events(monkeypatch):
    for event_type, route in [("BookingCancelled", "booking.cancelled"), ("BookingExpired", "booking.expired")]:
        body = {
            "eventId": str(uuid.uuid4()),
            "eventType": event_type,
            "eventVersion": 1,
            "occurredAt": datetime.now(timezone.utc).isoformat(),
            "producer": "booking-seat-service",
            "sagaId": str(uuid.uuid4()),
            "correlationId": str(uuid.uuid4()),
            "causationId": str(uuid.uuid4()),
            "payload": {"bookingId": str(uuid.uuid4())},
        }
        msg = SimpleNamespace(body=json.dumps(body).encode(), routing_key=route, ack=AsyncMock(), reject=AsyncMock())
        ingest = AsyncMock()
        monkeypatch.setattr(consumer, "process_event", ingest)
        await consumer.process_event_message(msg)
        ingest.assert_awaited_once()
        msg.ack.assert_awaited_once()


@pytest.mark.asyncio
async def test_ready_endpoint_and_cors_allowlist(monkeypatch):
    assert "*" not in settings.cors_origins

    fake_db = MagicMock()
    fake_db.command = AsyncMock(return_value={"ok": 1})
    with patch("app.main.get_database", return_value=fake_db):
        monkeypatch.setattr("app.main.rabbitmq.connection", None)
        monkeypatch.setattr("app.main.rabbitmq.channel", None)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://analytics.test") as client:
            unready = await client.get("/ready")
            assert unready.status_code == 503
            assert unready.json()["data"]["checks"]["rabbitmq"] == "DOWN"

            monkeypatch.setattr("app.main.rabbitmq.connection", SimpleNamespace(is_closed=False))
            monkeypatch.setattr("app.main.rabbitmq.channel", object())
            ready = await client.get("/ready")
            assert ready.status_code == 200
            assert ready.json()["data"]["status"] == "READY"

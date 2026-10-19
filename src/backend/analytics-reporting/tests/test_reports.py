import asyncio
import json
from types import SimpleNamespace
from app.messaging import consumer
import pytest
from fastapi.testclient import TestClient
from unittest.mock import patch, AsyncMock
from datetime import datetime, timezone
import uuid

from app.main import app

client = TestClient(app)

ADMIN_USER_ID = "a1b2c3d4-0000-0000-0000-000000000001"
PASSENGER_USER_ID = "a1b2c3d4-0000-0000-0000-000000000002"

ADMIN_HEADERS = {
    "x-user-id": ADMIN_USER_ID,
    "x-user-roles": "ADMIN",
    "x-request-id": str(uuid.uuid4())
}

PASSENGER_HEADERS = {
    "x-user-id": PASSENGER_USER_ID,
    "x-user-roles": "PASSENGER",
    "x-request-id": str(uuid.uuid4())
}

def test_dashboard_preset_today():
    with patch("app.repositories.mongo.report_repository.ReportRepository.get_dashboard_metrics", new_callable=AsyncMock) as mock_metrics:
        mock_metrics.return_value = {
            "totalRevenue": 15000000.0,
            "totalBookings": 12,
            "averageLoadFactor": 85.5,
            "activeFlights": 4
        }
        
        response = client.get("/api/v1/reports/dashboard", params={"preset": "TODAY"}, headers=ADMIN_HEADERS)
        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["data"]["metrics"]["totalRevenue"] == 15000000.0
        assert data["data"]["metrics"]["totalBookings"] == 12

def test_revenue_report():
    with patch("app.repositories.mongo.report_repository.ReportRepository.get_revenue_by_date", new_callable=AsyncMock) as mock_revenue:
        mock_revenue.return_value = [
            {"key": "VN", "revenue": "10000000.00", "bookingCount": 8}
        ]
        
        from_date = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        to_date = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        
        response = client.get(
            "/api/v1/reports/revenue",
            params={"from": from_date, "to": to_date, "groupBy": "airline"},
            headers=ADMIN_HEADERS
        )
        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["data"]["groupBy"] == "airline"
        assert len(data["data"]["items"]) == 1
        assert data["data"]["items"][0]["key"] == "VN"

def test_load_factor_report():
    with patch("app.repositories.mongo.report_repository.ReportRepository.get_load_factor", new_callable=AsyncMock) as mock_lf:
        mock_lf.return_value = (150, 180)
        
        from_date = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        to_date = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        
        response = client.get(
            "/api/v1/reports/load-factor",
            params={"from": from_date, "to": to_date},
            headers=ADMIN_HEADERS
        )
        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["data"]["soldSeats"] == 150
        assert data["data"]["totalSeats"] == 180

def test_snapshots_list():
    with patch("app.repositories.mongo.report_repository.ReportRepository.get_snapshots", new_callable=AsyncMock) as mock_snapshots:
        mock_snapshots.return_value = []
        
        from_date = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        to_date = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        
        response = client.get(
            "/api/v1/reports/snapshots",
            params={"snapshotType": "DAILY", "from": from_date, "to": to_date},
            headers=ADMIN_HEADERS
        )
        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert "items" in data["data"]

def test_rebuild_snapshot_accepted():
    from_date = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    to_date = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    
    payload = {
        "snapshotType": "DAILY",
        "from": from_date,
        "to": to_date
    }
    
    response = client.post("/api/v1/reports/snapshots/rebuild", json=payload, headers=ADMIN_HEADERS)
    assert response.status_code == 202
    data = response.json()
    assert data["success"] is True
    assert data["data"]["status"] == "QUEUED"

def test_passenger_cannot_access_dashboard():
    response = client.get("/api/v1/reports/dashboard", params={"preset": "TODAY"}, headers=PASSENGER_HEADERS)
    assert response.status_code == 403
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "FORBIDDEN"

def test_unauthenticated_cannot_access_dashboard():
    response = client.get("/api/v1/reports/dashboard", params={"preset": "TODAY"})
    assert response.status_code == 401
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "AUTHENTICATION_REQUIRED"

def test_reversed_dashboard_range_rejected():
    response = client.get(
        "/api/v1/reports/dashboard",
        params={"from": "2026-10-15T12:00:00Z", "to": "2026-10-14T12:00:00Z"},
        headers=ADMIN_HEADERS
    )
    assert response.status_code == 400
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "VALIDATION_ERROR"

def test_reversed_revenue_range_rejected():
    response = client.get(
        "/api/v1/reports/revenue",
        params={"from": "2026-10-15T12:00:00Z", "to": "2026-10-14T12:00:00Z", "groupBy": "day"},
        headers=ADMIN_HEADERS
    )
    assert response.status_code == 400
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "VALIDATION_ERROR"

def test_unknown_revenue_group_by_rejected():
    response = client.get(
        "/api/v1/reports/revenue",
        params={"from": "2026-10-01T00:00:00Z", "to": "2026-10-15T00:00:00Z", "groupBy": "month"},
        headers=ADMIN_HEADERS
    )
    assert response.status_code == 400
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "VALIDATION_ERROR"

def test_malformed_flight_id_rejected():
    response = client.get(
        "/api/v1/reports/load-factor",
        params={"from": "2026-10-01T00:00:00Z", "to": "2026-10-15T00:00:00Z", "flightId": "not-a-uuid"},
        headers=ADMIN_HEADERS
    )
    assert response.status_code == 400
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "VALIDATION_ERROR"

def test_unknown_snapshot_type_rejected():
    response = client.get(
        "/api/v1/reports/snapshots",
        params={"snapshotType": "RAW", "from": "2026-10-01T00:00:00Z", "to": "2026-10-15T00:00:00Z"},
        headers=ADMIN_HEADERS
    )
    assert response.status_code == 400
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "VALIDATION_ERROR"

def test_reversed_snapshot_range_rejected():
    response = client.get(
        "/api/v1/reports/snapshots",
        params={"snapshotType": "DAILY", "from": "2026-10-15T00:00:00Z", "to": "2026-10-01T00:00:00Z"},
        headers=ADMIN_HEADERS
    )
    assert response.status_code == 400
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "VALIDATION_ERROR"

def test_rebuild_with_server_managed_fields_rejected():
    payload = {
        "snapshotType": "DAILY",
        "from": "2026-10-01T00:00:00Z",
        "to": "2026-10-15T00:00:00Z",
        "jobId": "ffffffff-ffff-4fff-8fff-ffffffffffff",
        "status": "COMPLETED"
    }
    response = client.post("/api/v1/reports/snapshots/rebuild", json=payload, headers=ADMIN_HEADERS)
    assert response.status_code == 400
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "VALIDATION_ERROR"

def test_rebuild_with_reversed_dates_rejected():
    payload = {
        "snapshotType": "DAILY",
        "from": "2026-10-15T00:00:00Z",
        "to": "2026-10-01T00:00:00Z"
    }
    response = client.post("/api/v1/reports/snapshots/rebuild", json=payload, headers=ADMIN_HEADERS)
    assert response.status_code == 400
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "VALIDATION_ERROR"



# Sprint 5 transport checks. Projection/replay remains a Sprint 7 dependency.


def _reporting_event(event_type):
    def identifier():
        return str(uuid.uuid4())
    payloads = {
        "PaymentCompleted": {"paymentId": identifier(), "bookingId": identifier(),
                             "amount": "1000000.00", "transactionReference": "TXN-1"},
        "TicketIssued": {"bookingId": identifier(), "userId": identifier(), "paymentId": identifier(),
                         "tickets": [{"ticketId": identifier(), "seatId": identifier(),
                                      "pnrCode": "ABC123", "qrCode": "ticket:ABC123"}]},
        "BookingCreated": {"bookingId": identifier(), "userId": identifier(), "flightId": identifier(),
                           "sagaId": identifier(), "status": "PENDING_PAYMENT",
                           "amountSnapshot": "1000000.00", "expiresAt": "2026-10-20T12:00:00Z"},
        "FlightStatusChanged": {"flightId": identifier(), "oldStatus": "SCHEDULED", "newStatus": "DELAYED"},
        "FlightDeparted": {"flightId": identifier(), "previousStatus": "BOARDING", "newStatus": "DEPARTED"},
        "FlightCompleted": {"flightId": identifier(), "completedAt": "2026-10-19T12:00:00Z"},
    }
    return {"eventId": identifier(), "eventType": event_type, "eventVersion": 1,
            "occurredAt": "2026-10-19T12:00:00Z", "producer": "test-producer",
            "sagaId": payloads[event_type].get("sagaId", identifier()),
            "correlationId": identifier(), "payload": payloads[event_type]}


def _reporting_message(body, routing_key):
    return SimpleNamespace(body=json.dumps(body).encode(), routing_key=routing_key,
                           ack=AsyncMock(), reject=AsyncMock())


@pytest.mark.asyncio
@pytest.mark.parametrize("event_type", list(consumer.EVENTS))
async def test_reporting_accepts_contract_envelope_without_invented_fields(event_type):
    body = _reporting_event(event_type)
    message = _reporting_message(body, consumer.EVENTS[event_type][0])
    with patch.object(consumer, "process_event", new_callable=AsyncMock) as project:
        await consumer.process_event_message(message)
    envelope = project.await_args.args[0]
    assert str(envelope.eventId) == body["eventId"]
    assert envelope.payload == body["payload"]
    message.ack.assert_awaited_once()
    message.reject.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize("event_type", list(consumer.EVENTS))
async def test_pending_reporting_projections_retain_original_event_in_dlq(event_type):
    body = _reporting_event(event_type)
    message = _reporting_message(body, consumer.EVENTS[event_type][0])
    original = message.body
    await consumer.process_event_message(message)
    message.ack.assert_not_awaited()
    message.reject.assert_awaited_once_with(requeue=False)
    assert message.body == original


@pytest.mark.asyncio
@pytest.mark.parametrize("case", ["flat", "bad_amount", "missing_reference", "wrong_route", "missing_identity", "unknown_type"])
async def test_invalid_reporting_events_do_not_reach_projector(case):
    body = _reporting_event("PaymentCompleted")
    route = "payment.completed"
    if case == "flat":
        body = {"eventType": "PaymentCompleted", **body["payload"]}
    elif case == "bad_amount":
        body["payload"]["amount"] = "NaN"
    elif case == "missing_reference":
        del body["payload"]["transactionReference"]
    elif case == "wrong_route":
        route = "PaymentCompleted"
    elif case == "unknown_type":
        body["eventType"] = "PaymentComplete"
    else:
        del body["eventId"]
    message = _reporting_message(body, route)
    with patch.object(consumer, "process_event", new_callable=AsyncMock) as project:
        await consumer.process_event_message(message)
    project.assert_not_awaited()
    message.ack.assert_not_awaited()
    message.reject.assert_awaited_once_with(requeue=False)


@pytest.mark.asyncio
async def test_event_from_another_context_does_not_trigger_reporting_work():
    message = _reporting_message({"eventType": "UserRegistered", "payload": {"userId": str(uuid.uuid4())}},
                                 "identity.user.registered")
    with patch.object(consumer, "process_event", new_callable=AsyncMock) as project:
        await consumer.process_event_message(message)
    project.assert_not_awaited()
    message.ack.assert_awaited_once()
    message.reject.assert_not_awaited()


@pytest.mark.asyncio
async def test_reporting_consumer_uses_broker_queue_and_can_be_cancelled():
    channel, queue = AsyncMock(), AsyncMock()
    channel.get_queue.return_value = queue
    with (patch.object(consumer.rabbitmq, "connect", new_callable=AsyncMock),
          patch.object(consumer.rabbitmq, "channel", channel)):
        task = asyncio.create_task(consumer.start_consumer())
        await asyncio.sleep(0)
        channel.get_queue.assert_awaited_once_with("analytics.events.queue")
        queue.consume.assert_awaited_once_with(consumer.process_event_message)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task


@pytest.mark.asyncio
async def test_analytics_shutdown_cancels_consumer_and_closes_dependencies():
    from app import main
    started, stopped = asyncio.Event(), asyncio.Event()

    async def worker():
        started.set()
        try:
            await asyncio.Future()
        finally:
            stopped.set()

    with (patch.object(main, "connect_to_mongo", new_callable=AsyncMock),
          patch.object(main, "start_consumer", side_effect=worker),
          patch.object(main.rabbitmq, "close", new_callable=AsyncMock) as close_broker,
          patch.object(main, "close_mongo_connection", new_callable=AsyncMock) as close_mongo):
        async with main.lifespan(main.app):
            await started.wait()
        assert stopped.is_set()
        close_broker.assert_awaited_once()
        close_mongo.assert_awaited_once()

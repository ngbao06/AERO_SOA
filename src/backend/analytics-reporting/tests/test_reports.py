"""Real MongoDB/RabbitMQ regressions without database or transport mocks.

Set ANALYTICS_TEST_MONGO_URI (test-admin URI) and ANALYTICS_TEST_RABBITMQ_URL.
Tests create and delete only UUID-named databases and queues.
Run here: python -m pytest -p no:cacheprovider tests/test_reports.py
"""
import asyncio
import json
import os
from datetime import datetime
from uuid import UUID, uuid4

import aio_pika
import httpx
import pytest
import pytest_asyncio

pytestmark = pytest.mark.integration

from app.core import database
from app.core.config import settings
from app.main import app
from app.messaging.connection import rabbitmq
from app.messaging.consumer import process_snapshot_rebuild_message
from app.schemas.report import RebuildSnapshotRequest
from app.services.report_service import ReportService
from app.messaging.consumer import process_event_message, reconcile_pending_events
from app.schemas.envelope import EventEnvelope
from app.repositories.mongo.report_repository import ReportRepository

ADMIN_HEADERS = {"Authorization": "Bearer " + os.getenv("ANALYTICS_TEST_ADMIN_TOKEN", "")}
RANGE = {"from": "2026-10-01T00:00:00Z", "to": "2026-10-02T23:59:59Z"}


def utc(value):
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


@pytest_asyncio.fixture
async def mongo():
    uri = os.getenv("ANALYTICS_TEST_MONGO_URI")
    if not uri:
        pytest.skip("Set ANALYTICS_TEST_MONGO_URI for real MongoDB integration tests")
    name = f"analytics_integration_{uuid4().hex}"
    base, _, query = uri.partition("?")
    test_uri = f"{base.rsplit('/', 1)[0]}/{name}?{query or 'authSource=admin'}"
    previous_url = settings.MONGODB_URL
    previous_client, previous_db = database.db_instance.client, database.db_instance.db
    settings.MONGODB_URL = test_uri
    try:
        await database.connect_to_mongo()
        yield database.get_database()
    finally:
        client = database.db_instance.client
        if client is not None:
            assert name.startswith("analytics_integration_")
            await client.drop_database(name)
            client.close()
        settings.MONGODB_URL = previous_url
        database.db_instance.client, database.db_instance.db = previous_client, previous_db


@pytest_asyncio.fixture
async def client(mongo):
    if not os.getenv("ANALYTICS_TEST_ADMIN_TOKEN"):
        pytest.skip("Set ANALYTICS_TEST_ADMIN_TOKEN to a real Identity-issued admin token")
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app),
                                base_url="http://analytics.test", headers=ADMIN_HEADERS) as api:
        yield api


@pytest_asyncio.fixture
async def broker():
    uri = os.getenv("ANALYTICS_TEST_RABBITMQ_URL")
    if not uri:
        pytest.skip("Set ANALYTICS_TEST_RABBITMQ_URL for real RabbitMQ worker tests")
    previous_url, previous_queue = settings.RABBITMQ_URL, settings.RABBITMQ_SNAPSHOT_QUEUE
    name = f"analytics.snapshots.integration.{uuid4().hex}"
    settings.RABBITMQ_URL, settings.RABBITMQ_SNAPSHOT_QUEUE = uri, name
    try:
        await asyncio.wait_for(rabbitmq.connect(), timeout=10)
        yield rabbitmq
    finally:
        if rabbitmq.channel is not None:
            assert name.startswith("analytics.snapshots.integration.")
            await rabbitmq.channel.queue_delete(name, if_unused=False, if_empty=False)
        await rabbitmq.close()
        settings.RABBITMQ_URL, settings.RABBITMQ_SNAPSHOT_QUEUE = previous_url, previous_queue


async def seed_business_data(db):
    # Matching business dates have unrelated updated_at, and vice versa.
    await db.daily_revenue.insert_many([
        {"date": "2026-10-01", "total_revenue": 0.10, "successful_bookings": 1,
         "updated_at": utc("2026-10-21T12:00:00Z")},
        {"date": "2026-10-02", "total_revenue": 0.20, "successful_bookings": 2,
         "updated_at": utc("2026-09-01T12:00:00Z")},
        {"date": "2026-09-30", "total_revenue": 9999.0, "successful_bookings": 99,
         "updated_at": utc("2026-10-01T12:00:00Z")},
    ])
    flight_id = str(uuid4())
    await db.flight_occupancy.insert_many([
        {"flight_id": flight_id, "departure_time": utc("2026-10-01T12:00:00Z"),
         "sold_seats": 75, "total_seats": 100, "status": "SCHEDULED",
         "updated_at": utc("2026-10-21T12:00:00Z")},
        {"flight_id": str(uuid4()), "departure_time": utc("2026-09-30T12:00:00Z"),
         "sold_seats": 999, "total_seats": 1000, "status": "SCHEDULED",
         "updated_at": utc("2026-10-01T12:00:00Z")},
    ])
    return flight_id


@pytest.mark.asyncio
async def test_dashboard_uses_business_dates_in_real_mongo(client, mongo):
    await seed_business_data(mongo)
    response = await client.get("/api/v1/reports/dashboard", params=RANGE)
    assert response.status_code == 200, response.text
    assert response.json()["data"]["metrics"] == {
        "totalRevenue": "0.30", "successfulBookings": 3,
        "soldSeats": 75, "totalSeats": 100, "loadFactor": 0.75,
    }


@pytest.mark.asyncio
async def test_revenue_day_uses_business_date_and_decimal_money(client, mongo):
    await seed_business_data(mongo)
    response = await client.get("/api/v1/reports/revenue", params={**RANGE, "groupBy": "day"})
    assert response.status_code == 200, response.text
    assert response.json()["data"]["items"] == [
        {"key": "2026-10-01", "revenue": "0.10", "bookingCount": 1},
        {"key": "2026-10-02", "revenue": "0.20", "bookingCount": 2},
    ]


@pytest.mark.asyncio
@pytest.mark.parametrize("specific_flight", [False, True])
async def test_load_factor_filters_departure_time(client, mongo, specific_flight):
    flight_id = await seed_business_data(mongo)
    params = {**RANGE, **({"flightId": flight_id} if specific_flight else {})}
    response = await client.get("/api/v1/reports/load-factor", params=params)
    assert response.status_code == 200, response.text
    data = response.json()["data"]
    assert (data["soldSeats"], data["totalSeats"], data["loadFactor"]) == (75, 100, 0.75)


@pytest.mark.asyncio
async def test_offsets_are_converted_to_utc_business_dates(client, mongo):
    await seed_business_data(mongo)
    response = await client.get("/api/v1/reports/revenue", params={
        "from": "2026-10-01T07:00:00+07:00", "to": "2026-10-02T06:59:59+07:00", "groupBy": "day",
    })
    assert response.status_code == 200, response.text
    assert [row["key"] for row in response.json()["data"]["items"]] == ["2026-10-01"]


@pytest.mark.asyncio
@pytest.mark.parametrize("group_by", ["airline", "route"])
async def test_dimension_without_payments_returns_valid_empty_page(client, mongo, group_by):
    await seed_business_data(mongo)
    response = await client.get("/api/v1/reports/revenue", params={**RANGE, "groupBy": group_by})
    assert response.status_code == 200, response.text
    assert response.json()["data"]["items"] == []
    assert response.json()["data"]["pagination"]["total"] == 0


@pytest.mark.asyncio
async def test_revenue_dimensions_from_flight_event_are_dated_and_refund_once(mongo):
    flight_id, booking_id, payment_id = str(uuid4()), str(uuid4()), str(uuid4())
    await mongo.flight_occupancy.insert_one({
        "flight_id": flight_id, "departure_time": utc(RANGE["from"]),
        "total_seats": 2, "sold_seats": 0, "status": "SCHEDULED",
    })
    service = ReportService()
    created = event("FlightCreated", {
        "flightId": flight_id, "flightNumber": "VN123", "planeId": str(uuid4()),
        "airlineCode": "VN", "departureIata": "SGN", "arrivalIata": "HAN",
        "seats": [{"seatNumber": "1A", "cabinClass": "ECONOMY"}],
    })
    await service.ingest_event(EventEnvelope.model_validate(created))
    await service.ingest_event(EventEnvelope.model_validate(event("BookingCreated", {
        "bookingId": booking_id, "userId": str(uuid4()), "flightId": flight_id,
        "sagaId": str(uuid4()), "status": "PENDING_PAYMENT",
        "amountSnapshot": "120.50", "expiresAt": "2026-10-02T00:00:00Z",
    })))
    paid = event("PaymentCompleted", {
        "paymentId": payment_id, "bookingId": booking_id,
        "amount": "120.50", "transactionReference": "tx-dimension",
    })
    await service.ingest_event(EventEnvelope.model_validate(paid))
    await service.ingest_event(EventEnvelope.model_validate(paid))
    for group_by, key in (("route", "SGN-HAN"), ("airline", "VN")):
        items, total = await service.repo.get_revenue_by_date(
            utc(RANGE["from"]), utc(RANGE["to"]), group_by)
        assert items == [{"key": key, "revenue": "120.50", "bookingCount": 1}]
        assert total == 1
        outside, total = await service.repo.get_revenue_by_date(
            utc("2026-10-02T00:00:00Z"), utc(RANGE["to"]), group_by)
        assert outside == [] and total == 0
    refunded = event("PaymentRefunded", {
        "paymentId": payment_id, "bookingId": booking_id,
        "refundId": str(uuid4()), "amount": "120.50", "status": "REFUNDED",
    })
    await service.ingest_event(EventEnvelope.model_validate(refunded))
    await service.ingest_event(EventEnvelope.model_validate(refunded))
    for group_by in ("route", "airline"):
        items, _ = await service.repo.get_revenue_by_date(
            utc(RANGE["from"]), utc(RANGE["to"]), group_by)
        assert items[0]["revenue"] == "0.00"
        assert items[0]["bookingCount"] == 0


@pytest.mark.asyncio
async def test_reconciler_revisits_legacy_completed_payment_without_dimensions(mongo):
    identity = str(uuid4())
    await mongo.processed_events.insert_one({
        "_id": identity, "event_id": identity, "event_type": "PaymentCompleted",
        "route_state": "done", "booking_id": str(uuid4()),
        "received_at": utc(RANGE["from"]), "date": "2026-10-01",
        "payload": {"amount": "50.00"},
    })
    pending = await ReportRepository().pending_route_events()
    assert [row["_id"] for row in pending] == [identity]


@pytest.mark.asyncio
async def test_snapshot_lookup_uses_business_period_not_generation_time(client, mongo):
    await mongo.report_snapshots.insert_many([
        {"snapshot_type": "DAILY", "period_start": utc(RANGE["from"]),
         "period_end": utc(RANGE["to"]), "created_at": utc("2026-10-21T12:00:00Z"),
         "data": {"totalRevenue": "12.00"}},
        {"snapshot_type": "DAILY", "period_start": utc("2026-09-01T00:00:00Z"),
         "period_end": utc("2026-09-01T23:59:59Z"), "created_at": utc(RANGE["from"]),
         "data": {"totalRevenue": "99.00"}},
    ])
    response = await client.get("/api/v1/reports/snapshots", params={**RANGE, "snapshotType": "DAILY"})
    assert response.status_code == 200, response.text
    items = response.json()["data"]["items"]
    assert len(items) == 1
    assert items[0]["metrics"]["totalRevenue"] == "12.00"


@pytest.mark.asyncio
@pytest.mark.parametrize("snapshot_type,days", [("DAILY", [1, 2]), ("WEEKLY", [1, 5]), ("MONTHLY", [1])])
async def test_worker_partitions_periods_and_upserts_real_snapshots(mongo, snapshot_type, days):
    await seed_business_data(mongo)
    request = RebuildSnapshotRequest.model_validate({
        "snapshotType": snapshot_type, "from": RANGE["from"],
        "to": RANGE["to"] if snapshot_type == "DAILY" else "2026-10-05T23:59:59Z",
    })
    service = ReportService()
    for _ in range(2):
        assert await service.rebuild_snapshot_periods(request) == len(days)
    snapshots = await mongo.report_snapshots.find().sort("period_start", 1).to_list(None)
    assert len(snapshots) == len(days)
    assert [row["period_start"].day for row in snapshots] == days
    assert sum(float(row["data"]["totalRevenue"]) for row in snapshots) == pytest.approx(0.30)
    assert all(set(row) == {"_id", "snapshot_type", "period_start", "period_end", "created_at", "data"}
               for row in snapshots)


@pytest.mark.asyncio
async def test_rebuild_202_is_a_durable_job_consumed_into_mongo(client, mongo, broker):
    await seed_business_data(mongo)
    payload = {**RANGE, "snapshotType": "DAILY"}
    response = await client.post("/api/v1/reports/snapshots/rebuild", json=payload)
    assert response.status_code == 202, response.text
    job_id = response.json()["data"]["jobId"]
    UUID(job_id)
    message = await broker.snapshot_queue.get(timeout=5)
    assert message.message_id == job_id
    assert message.delivery_mode == aio_pika.DeliveryMode.PERSISTENT
    assert json.loads(message.body) == payload
    assert await mongo.report_snapshots.count_documents({}) == 0
    await message.nack(requeue=True)
    # Reconnect before consuming: the job must survive the API connection.
    await broker.close()
    await broker.connect()
    completed = asyncio.Event()

    async def observed_worker(incoming):
        await process_snapshot_rebuild_message(incoming)
        completed.set()

    tag = await broker.snapshot_queue.consume(observed_worker)
    try:
        await asyncio.wait_for(completed.wait(), timeout=10)
        response = await client.get("/api/v1/reports/snapshots", params=payload)
        assert response.status_code == 200, response.text
        assert len(response.json()["data"]["items"]) == 2
        snapshots = await mongo.report_snapshots.find().to_list(None)
        assert {row["data"]["totalRevenue"] for row in snapshots} == {"0.10", "0.20"}
        assert (await broker.snapshot_queue.declare()).message_count == 0
    finally:
        await broker.snapshot_queue.cancel(tag)


@pytest.mark.asyncio
async def test_closed_real_broker_does_not_return_fake_202(client, broker):
    await broker.close()
    response = await client.post("/api/v1/reports/snapshots/rebuild", json={**RANGE, "snapshotType": "DAILY"})
    assert response.status_code == 503, response.text
    assert response.json()["success"] is False
    # Restore the connection so fixture cleanup can delete its isolated queue.
    await broker.connect()


@pytest.mark.asyncio
@pytest.mark.parametrize("invalid_payload", [True, False])
async def test_invalid_job_or_database_failure_is_preserved_in_real_dlq(broker, mongo, invalid_payload):
    routing_key = f"analytics.integration.{uuid4().hex}"
    dlx = await broker.channel.get_exchange("aero.dlx")
    dead = await broker.channel.declare_queue(exclusive=True, auto_delete=True)
    await dead.bind(dlx, routing_key=routing_key)
    work = await broker.channel.declare_queue(exclusive=True, auto_delete=True, arguments={
        "x-dead-letter-exchange": "aero.dlx", "x-dead-letter-routing-key": routing_key,
    })
    await work.consume(process_snapshot_rebuild_message)
    if invalid_payload:
        original = b'{"snapshotType":"INVALID"}'
    else:
        # A real Mongo aggregation failure must exhaust retries, not ACK success.
        await mongo.daily_revenue.insert_one({
            "date": "2026-10-01", "total_revenue": "not-a-number", "successful_bookings": 1,
        })
        original = json.dumps({**RANGE, "snapshotType": "DAILY"}).encode()
    await broker.channel.default_exchange.publish(
        aio_pika.Message(body=original, message_id=str(uuid4())), routing_key=work.name,
    )
    async with dead.iterator() as messages:
        message = await asyncio.wait_for(anext(messages), timeout=10)
        assert message.body == original
        assert message.headers["x-death"][0]["reason"] == "rejected"
        await message.ack()
    assert await mongo.report_snapshots.count_documents({}) == 0


@pytest.mark.asyncio
@pytest.mark.parametrize("path,params", [
    ("dashboard", {"from": RANGE["to"], "to": RANGE["from"]}),
    ("revenue", {**RANGE, "groupBy": "unknown"}),
    ("load-factor", {**RANGE, "flightId": "invalid-uuid"}),
    ("snapshots", {**RANGE, "snapshotType": "RAW"}),
])
async def test_invalid_queries_are_rejected_with_real_dependencies(client, path, params):
    response = await client.get(f"/api/v1/reports/{path}", params=params)
    assert response.status_code == 400, response.text
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


@pytest.mark.asyncio
@pytest.mark.parametrize("extra", [{"jobId": str(uuid4())}, {"from": RANGE["to"], "to": RANGE["from"]}])
async def test_invalid_rebuild_cannot_enqueue(client, extra):
    response = await client.post("/api/v1/reports/snapshots/rebuild", json={**RANGE, "snapshotType": "DAILY", **extra})
    assert response.status_code == 400, response.text


@pytest.mark.asyncio
@pytest.mark.parametrize("headers,status", [({}, 401), ({"x-user-id": str(uuid4()), "x-user-roles": "ADMIN"}, 401)])
async def test_report_access_control_with_real_dependencies(client, headers, status):
    client.headers.clear()
    response = await client.get("/api/v1/reports/dashboard", params=RANGE, headers=headers)
    assert response.status_code == status, response.text


@pytest.mark.asyncio
@pytest.mark.parametrize("path,extra", [("dashboard", {}), ("revenue", {"groupBy": "day"}),
                                      ("load-factor", {}), ("snapshots", {"snapshotType": "DAILY"})])
async def test_ranges_over_90_days_are_rejected(client, path, extra):
    response = await client.get(f"/api/v1/reports/{path}", params={
        "from": "2025-01-01T00:00:00Z", "to": "2026-01-01T00:00:00Z", **extra})
    assert response.status_code == 400
    assert "90 days" in response.json()["message"]
    response = await client.post("/api/v1/reports/snapshots/rebuild", json={
        "snapshotType": "MONTHLY", "from": "2025-01-01T00:00:00Z", "to": "2026-01-01T00:00:00Z"})
    assert response.status_code == 400


@pytest.mark.asyncio
async def test_revenue_and_snapshots_pagination_returns_every_row(client, mongo):
    await seed_business_data(mongo)
    seen=[]
    for page in (1, 2, 3):
        response=await client.get("/api/v1/reports/revenue",params={**RANGE,"groupBy":"day","page":page,"pageSize":1})
        assert response.status_code==200,response.text
        data=response.json()["data"]
        assert data["pagination"]=={"page":page,"pageSize":1,"total":2,"totalPages":2}
        seen.extend(item["key"] for item in data["items"])
    assert seen==["2026-10-01","2026-10-02"]
    await ReportService().rebuild_snapshot_periods(RebuildSnapshotRequest.model_validate({**RANGE,"snapshotType":"DAILY"}))
    seen=[]
    for page in (1,2):
        response=await client.get("/api/v1/reports/snapshots",params={**RANGE,"snapshotType":"DAILY","page":page,"pageSize":1})
        assert response.status_code==200,response.text
        assert response.json()["data"]["pagination"]["total"]==2
        seen.extend(item["periodStart"] for item in response.json()["data"]["items"])
    assert len(set(seen))==2


def event(event_type,payload):
    return {"eventId":str(uuid4()),"eventType":event_type,"eventVersion":1,
            "occurredAt":"2026-10-01T12:00:00Z","producer":"integration-test",
            "sagaId":str(uuid4()),"correlationId":str(uuid4()),"payload":payload}


@pytest_asyncio.fixture
async def ingestion(broker,mongo):
    queue=await broker.channel.declare_queue(exclusive=True,auto_delete=True)
    completed=asyncio.Queue()
    async def observed(message):
        await process_event_message(message)
        await completed.put(message.message_id)
    await queue.consume(observed)
    exchange=await broker.channel.declare_exchange(f"analytics.integration.{uuid4().hex}",type="topic",auto_delete=True)
    for key in ("payment.completed","payment.refunded","booking.created","ticket.issued","flight.departed","flight.status.changed","flight.completed"):
        await queue.bind(exchange,routing_key=key)
    routes={"PaymentCompleted":"payment.completed","PaymentRefunded":"payment.refunded","BookingCreated":"booking.created","TicketIssued":"ticket.issued",
            "FlightDeparted":"flight.departed","FlightStatusChanged":"flight.status.changed","FlightCompleted":"flight.completed"}
    async def deliver(body):
        await exchange.publish(aio_pika.Message(body=json.dumps(body).encode(),message_id=body["eventId"]),
                               routing_key=routes[body["eventType"]])
        assert await asyncio.wait_for(completed.get(),timeout=10)==body["eventId"]
    yield deliver
    await exchange.delete(if_unused=False)


@pytest.mark.asyncio
async def test_real_payment_ingestion_deduplicates_events_and_business_identity(client,mongo,ingestion):
    body=event("PaymentCompleted",{"paymentId":str(uuid4()),"bookingId":str(uuid4()),
                                   "amount":"123.45","transactionReference":"integration-transaction"})
    await ingestion(body)
    await ingestion(body)
    await ingestion({**body,"eventId":str(uuid4())})
    response=await client.get("/api/v1/reports/dashboard",params=RANGE)
    assert response.status_code==200,response.text
    assert response.json()["data"]["metrics"]["totalRevenue"]=="123.45"
    assert response.json()["data"]["metrics"]["successfulBookings"]==1
    assert await mongo.processed_events.count_documents({"event_type":"PaymentCompleted"})==1


@pytest.mark.asyncio
async def test_ticket_before_booking_is_reconciled_without_double_sold_seats(mongo,ingestion):
    booking_id,flight_id=str(uuid4()),str(uuid4())
    await mongo.flight_occupancy.insert_one({"flight_id":flight_id,"departure_time":utc(RANGE["from"]),
                                             "total_seats":100,"sold_seats":0,"status":"SCHEDULED"})
    ticket=event("TicketIssued",{"bookingId":booking_id,"userId":str(uuid4()),"paymentId":str(uuid4()),
                                 "tickets":[{"ticketId":str(uuid4()),"seatId":str(uuid4()),"pnrCode":"ABC123","qrCode":"qr"}]})
    await ingestion(ticket)
    assert (await mongo.processed_events.find_one({"event_id":ticket["eventId"]}))["state"]=="pending"
    booking=event("BookingCreated",{"bookingId":booking_id,"userId":ticket["payload"]["userId"],
                                     "flightId":flight_id,"sagaId":str(uuid4()),"status":"PENDING_PAYMENT",
                                     "amountSnapshot":"100.00","expiresAt":"2026-10-02T00:00:00Z"})
    await ingestion(booking)
    worker=asyncio.create_task(reconcile_pending_events())
    try:
        for _ in range(100):
            saved=await mongo.processed_events.find_one({"event_id":ticket["eventId"]})
            if saved["state"]=="done":
                break
            await asyncio.sleep(0.05)
        assert saved["state"]=="done"
    finally:
        worker.cancel()
        with pytest.raises(asyncio.CancelledError):
            await worker
    await ingestion(ticket)
    assert (await mongo.flight_occupancy.find_one({"flight_id":flight_id}))["sold_seats"]==1


@pytest.mark.asyncio
async def test_journal_recovery_and_stale_projection_cannot_overwrite_newer_totals(mongo):
    repository=ReportRepository()
    first=EventEnvelope.model_validate(event("PaymentCompleted",{"paymentId":str(uuid4()),"bookingId":str(uuid4()),
        "amount":"0.10","transactionReference":"first"}))
    second=EventEnvelope.model_validate(event("PaymentCompleted",{"paymentId":str(uuid4()),"bookingId":str(uuid4()),
        "amount":"0.20","transactionReference":"second"}))
    await repository.store_event(first)
    older=await repository.next_projection_version()
    await repository.store_event(second)
    newer=await repository.next_projection_version()
    await repository.project_revenue("2026-10-01",newer)
    await repository.project_revenue("2026-10-01",older)
    await ReportService().ingest_event(first)
    await ReportService().ingest_event(second)
    row=await mongo.daily_revenue.find_one({"date":"2026-10-01"})
    assert str(row["total_revenue"])=="0.30"
    assert row["successful_bookings"]==2


@pytest.mark.asyncio
async def test_completed_flight_projection_survives_duplicate_and_late_departure(mongo, ingestion):
    flight_id = str(uuid4())
    await mongo.flight_occupancy.insert_one({
        "flight_id": flight_id, "departure_time": utc(RANGE["from"]),
        "total_seats": 100, "sold_seats": 3, "status": "BOARDING"})
    completed = event("FlightCompleted", {"flightId": flight_id, "completedAt": "2026-10-01T13:00:00Z"})
    completed["occurredAt"] = "2026-10-01T13:00:00Z"
    await ingestion(completed)
    await ingestion(completed)
    await ingestion(event("FlightDeparted", {
        "flightId": flight_id, "previousStatus": "BOARDING", "newStatus": "DEPARTED"}))
    row = await mongo.flight_occupancy.find_one({"flight_id": flight_id})
    assert row["status"] == "COMPLETED"
    assert row["sold_seats"] == 3
    assert await mongo.processed_events.count_documents({"event_type": "FlightCompleted"}) == 1
    assert await mongo.processed_events.count_documents({"state": "pending"}) == 0


@pytest.mark.asyncio
async def test_passenger_token_cannot_be_escalated_by_admin_headers(client):
    token=os.getenv("ANALYTICS_TEST_PASSENGER_TOKEN")
    assert token,"Set ANALYTICS_TEST_PASSENGER_TOKEN from real Identity for this security regression"
    response=await client.get("/api/v1/reports/dashboard",params=RANGE,headers={
        "Authorization":"Bearer "+token,"X-User-Id":str(uuid4()),"X-User-Roles":"ADMIN"})
    assert response.status_code==403,response.text


@pytest.mark.asyncio
async def test_tampered_token_is_rejected_by_real_identity(client):
    token=os.environ["ANALYTICS_TEST_ADMIN_TOKEN"]
    parts=token.split(".")
    parts[2]=("A" if parts[2][0]!="A" else "B")+parts[2][1:]
    response=await client.get("/api/v1/reports/dashboard",params=RANGE,headers={"Authorization":"Bearer "+".".join(parts)})
    assert response.status_code==401,response.text


@pytest.mark.asyncio
async def test_identity_unavailability_never_falls_back_to_admin_headers(client):
    previous=settings.IDENTITY_VERIFY_URL
    settings.IDENTITY_VERIFY_URL="http://127.0.0.1:1/api/v1/auth/verify"
    try:
        response=await client.get("/api/v1/reports/dashboard",params=RANGE,headers={
            "X-User-Id":str(uuid4()),"X-User-Roles":"ADMIN"})
        assert response.status_code==503,response.text
    finally:
        settings.IDENTITY_VERIFY_URL=previous


@pytest.mark.asyncio
async def test_snapshot_pagination_can_read_beyond_the_old_100_row_cutoff(client,mongo):
    from datetime import timedelta
    start=utc(RANGE["from"])
    await mongo.report_snapshots.insert_many([
        {"snapshot_type":"DAILY","period_start":start+timedelta(seconds=i),
         "period_end":start+timedelta(seconds=i+1),"created_at":start,"data":{}}
        for i in range(101)])
    lengths=[]
    for page in (1,2):
        response=await client.get("/api/v1/reports/snapshots",params={**RANGE,"snapshotType":"DAILY","page":page,"pageSize":100})
        assert response.status_code==200,response.text
        assert response.json()["data"]["pagination"]["total"]==101
        lengths.append(len(response.json()["data"]["items"]))
    assert lengths==[100,1]


@pytest.mark.asyncio
async def test_route_projection_waits_for_booking_and_preserves_history_on_replay(mongo):
    from app.services.report_service import verify_read_models as verify
    service = ReportService()
    flight_id, booking_id = str(uuid4()), str(uuid4())
    await mongo.flight_occupancy.insert_one({
        "flight_id": flight_id, "route_key": "SGN-HAN", "airline_code": "VN", "departure_time": utc(RANGE["from"]),
        "total_seats": 100, "sold_seats": 0, "status": "SCHEDULED"})
    await mongo.route_popularity.insert_one({"route_key": "SGN-HAN", "total_revenue": 10, "bookings_count": 2})
    payment = EventEnvelope.model_validate(event("PaymentCompleted", {
        "paymentId": str(uuid4()), "bookingId": booking_id, "amount": "12.34", "transactionReference": "route-test"}))
    await service.ingest_event(payment)
    saved = await mongo.processed_events.find_one({"event_id": str(payment.eventId)})
    assert not await service.project_payment_route(saved)
    assert not (await verify(mongo))["complete"]
    # Daily revenue is usable even though the route is not yet known.
    assert str((await mongo.daily_revenue.find_one({}))["total_revenue"]) == "12.34"
    booking = EventEnvelope.model_validate(event("BookingCreated", {
        "bookingId": booking_id, "userId": str(uuid4()), "flightId": flight_id, "sagaId": str(uuid4()),
        "status": "PENDING_PAYMENT", "amountSnapshot": "12.34", "expiresAt": "2026-10-02T00:00:00Z"}))
    await service.ingest_event(booking)
    assert await service.project_payment_route(saved)
    older = await service.repo.next_projection_version()
    for _ in range(3):
        await service.ingest_event(payment)
        assert await service.project_payment_route(saved)
    await service.repo.project_route("SGN-HAN", older)
    route = await mongo.route_popularity.find_one({"route_key": "SGN-HAN"})
    assert str(route["total_revenue"]) == "22.34"
    assert route["bookings_count"] == 3
    assert route["baseline_revenue"] == 10
    assert (await verify(mongo))["consistent"]
    assert (await verify(mongo))["complete"]


@pytest.mark.asyncio
async def test_background_route_reconciliation_separates_routes_from_real_events(mongo, ingestion):
    payments = []
    for route, amount in (("SGN-HAN", "0.10"), ("HAN-DAD", "0.20")):
        flight_id, booking_id = str(uuid4()), str(uuid4())
        await mongo.flight_occupancy.insert_one({
            "flight_id": flight_id, "route_key": route, "airline_code": "VN", "departure_time": utc(RANGE["from"]),
            "total_seats": 100, "sold_seats": 0, "status": "SCHEDULED"})
        payment = event("PaymentCompleted", {"paymentId": str(uuid4()), "bookingId": booking_id,
                                             "amount": amount, "transactionReference": "worker-test"})
        await ingestion(payment)
        await ingestion(event("BookingCreated", {
            "bookingId": booking_id, "userId": str(uuid4()), "flightId": flight_id, "sagaId": str(uuid4()),
            "status": "PENDING_PAYMENT", "amountSnapshot": amount, "expiresAt": "2026-10-02T00:00:00Z"}))
        payments.append(payment)
    worker = asyncio.create_task(reconcile_pending_events())
    try:
        for _ in range(100):
            if await mongo.processed_events.count_documents({"route_state": "done"}) == 2:
                break
            await asyncio.sleep(.05)
        assert await mongo.processed_events.count_documents({"route_state": "done"}) == 2
    finally:
        worker.cancel()
        with pytest.raises(asyncio.CancelledError):
            await worker
    for payment in payments:
        await ingestion(payment)
    rows = {row["route_key"]: row async for row in mongo.route_popularity.find({})}
    assert str(rows["SGN-HAN"]["total_revenue"]) == "0.10"
    assert str(rows["HAN-DAD"]["total_revenue"]) == "0.20"
    assert all(row["bookings_count"] == 1 for row in rows.values())


@pytest.mark.asyncio
async def test_read_model_audit_detects_drift_and_repair_preserves_baselines(mongo):
    from app.services.report_service import verify_read_models as verify, repair_read_models as repair
    service = ReportService()
    flight_id, booking_id = str(uuid4()), str(uuid4())
    await mongo.flight_occupancy.insert_one({
        "flight_id": flight_id, "route_key": "HAN-SGN", "airline_code": "VN", "departure_time": utc(RANGE["from"]),
        "total_seats": 100, "sold_seats": 4, "status": "SCHEDULED"})
    await mongo.daily_revenue.insert_one({"date": "2026-10-01", "total_revenue": 10, "successful_bookings": 2})
    booking = EventEnvelope.model_validate(event("BookingCreated", {
        "bookingId": booking_id, "userId": str(uuid4()), "flightId": flight_id, "sagaId": str(uuid4()),
        "status": "PENDING_PAYMENT", "amountSnapshot": "0.10", "expiresAt": "2026-10-02T00:00:00Z"}))
    await service.ingest_event(booking)
    await service.ingest_event(EventEnvelope.model_validate(event("TicketIssued", {
        "bookingId": booking_id, "userId": booking.payload["userId"], "paymentId": str(uuid4()),
        "tickets": [{"ticketId": str(uuid4()), "seatId": str(uuid4()), "pnrCode": "CHECK1", "qrCode": "qr"}]})))
    await service.ingest_event(EventEnvelope.model_validate(event("PaymentCompleted", {
        "paymentId": str(uuid4()), "bookingId": booking_id, "amount": "0.10", "transactionReference": "audit-test"})))
    await repair(mongo)
    assert (await verify(mongo))["consistent"]
    for collection, field in (("daily_revenue", "total_revenue"), ("route_popularity", "total_revenue"),
                              ("flight_occupancy", "sold_seats")):
        await mongo[collection].update_one({}, {"$set": {field: 999}})
    assert len((await verify(mongo))["differences"]) == 3
    await repair(mongo)
    await repair(mongo)
    assert (await verify(mongo))["consistent"]
    assert str((await mongo.daily_revenue.find_one({}))["total_revenue"]) == "10.10"
    assert (await mongo.flight_occupancy.find_one({}))["sold_seats"] == 5


@pytest.mark.asyncio
async def test_indexed_dashboard_query_p95_under_one_second_on_real_mongo(mongo):
    import math
    from datetime import timedelta
    from time import perf_counter
    start = utc("2026-10-01T00:00:00Z")
    await mongo.daily_revenue.insert_many([
        {"date": (start + timedelta(days=i)).date().isoformat(), "total_revenue": "0.10", "successful_bookings": 1}
        for i in range(90)])
    await mongo.flight_occupancy.insert_many([
        {"flight_id": str(uuid4()), "departure_time": start + timedelta(days=i % 90),
         "total_seats": 100, "sold_seats": 50, "status": "SCHEDULED"} for i in range(10000)])
    repository, elapsed = ReportRepository(), []
    for _ in range(21):
        tick = perf_counter()
        result = await repository.get_dashboard_metrics(start, start + timedelta(days=89))
        elapsed.append(perf_counter() - tick)
        assert result["totalRevenue"] == "9.00"
        assert result["soldSeats"] == 500000
    p95 = sorted(elapsed[1:])[math.ceil(20 * .95) - 1]
    print(f"Dashboard Mongo query p95={p95 * 1000:.2f}ms; 90 days, 10000 flights, 20 measured requests")
    assert p95 < 1
    for collection, names in (
        (mongo.processed_events, {"uq_reporting_event", "uq_reporting_business_event", "idx_event_pending_route"}),
        (mongo.flight_occupancy, {"idx_occupancy_flight_departure", "idx_occupancy_route"}),
        (mongo.route_popularity, {"idx_route_key_unique"}),
    ):
        indexes = await collection.index_information()
        assert names <= indexes.keys()
        assert all("expireAfterSeconds" not in index for index in indexes.values())


@pytest.mark.asyncio
async def test_refund_event_deducts_revenue_and_route_popularity_idempotently(client, mongo, ingestion):
    from app.services.report_service import verify_read_models as verify

    flight_id, booking_id, payment_id = str(uuid4()), str(uuid4()), str(uuid4())
    await mongo.flight_occupancy.insert_one({
        "flight_id": flight_id,
        "route_key": "SGN-HAN",
        "airline_code": "VN",
        "departure_time": utc(RANGE["from"]),
        "total_seats": 100,
        "sold_seats": 1,
        "status": "SCHEDULED",
    })
    await ingestion(event("BookingCreated", {
        "bookingId": booking_id,
        "userId": str(uuid4()),
        "flightId": flight_id,
        "sagaId": str(uuid4()),
        "status": "PENDING_PAYMENT",
        "amountSnapshot": "200.00",
        "expiresAt": "2026-10-02T00:00:00Z",
    }))
    await ingestion(event("PaymentCompleted", {
        "paymentId": payment_id,
        "bookingId": booking_id,
        "amount": "200.00",
        "transactionReference": "tx-refund-test",
    }))
    refund = event("PaymentRefunded", {
        "paymentId": payment_id,
        "bookingId": booking_id,
        "refundId": str(uuid4()),
        "amount": "200.00",
        "reason": "CANCELLED_BY_PASSENGER",
        "providerRefundId": "RF-TEST-1",
        "refundReference": "RF-TEST-1",
        "status": "REFUNDED",
    })
    await ingestion(refund)
    await ingestion(refund)
    await ingestion({**refund, "eventId": str(uuid4())})

    response = await client.get("/api/v1/reports/dashboard", params=RANGE)
    assert response.status_code == 200, response.text
    assert response.json()["data"]["metrics"]["totalRevenue"] == "0.00"
    assert response.json()["data"]["metrics"]["successfulBookings"] == 0

    route_row = await mongo.route_popularity.find_one({"route_key": "SGN-HAN"})
    assert str(route_row["total_revenue"]) == "0.00"
    assert route_row["bookings_count"] == 0
    assert await mongo.processed_events.count_documents({"event_type": "PaymentRefunded"}) == 1
    assert (await verify(mongo))["consistent"]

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

from app.core import database
from app.core.config import settings
from app.main import app
from app.messaging.connection import rabbitmq
from app.messaging.consumer import process_snapshot_rebuild_message
from app.schemas.report import RebuildSnapshotRequest
from app.services.report_service import ReportService

ADMIN_HEADERS = {"x-user-id": str(uuid4()), "x-user-roles": "ADMIN"}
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
@pytest.mark.parametrize("group_by,reason", [("airline", "airline"), ("route", "business date")])
async def test_missing_dimensions_are_explicit_not_fake_empty_success(client, mongo, group_by, reason):
    await seed_business_data(mongo)
    response = await client.get("/api/v1/reports/revenue", params={**RANGE, "groupBy": group_by})
    assert response.status_code == 503, response.text
    assert response.json()["success"] is False
    assert reason in response.json()["message"]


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
@pytest.mark.parametrize("headers,status", [({}, 401), ({"x-user-id": str(uuid4()), "x-user-roles": "PASSENGER"}, 403)])
async def test_report_access_control_with_real_dependencies(client, headers, status):
    client.headers.clear()
    response = await client.get("/api/v1/reports/dashboard", params=RANGE, headers=headers)
    assert response.status_code == status, response.text

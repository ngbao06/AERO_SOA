import asyncio
import json
import logging
from uuid import UUID
from pymongo.errors import PyMongoError

from app.messaging.connection import rabbitmq
from app.schemas.envelope import EventEnvelope
from app.schemas.report import (
    BookingCancelledPayload, BookingCreatedPayload, BookingExpiredPayload,
    FlightCompletedPayload, FlightDepartedPayload,
    FlightStatusChangedPayload, FlightCreatedPayload, PaymentCompletedPayload, PaymentRefundedPayload,
    TicketIssuedPayload, RebuildSnapshotRequest,
)
from app.services.report_service import ReportService, ProjectionPending
from app.repositories.mongo.report_repository import ReportRepository

logger = logging.getLogger(__name__)

EVENTS = {
    "FlightCreated": (("flight.created",), FlightCreatedPayload),
    "BookingCreated": (("booking.created",), BookingCreatedPayload),
    "BookingCancelled": (("booking.cancelled",), BookingCancelledPayload),
    "BookingExpired": (("booking.expired",), BookingExpiredPayload),
    "PaymentCompleted": (("payment.completed",), PaymentCompletedPayload),
    "PaymentRefunded": (("payment.refunded",), PaymentRefundedPayload),
    "RefundCompleted": (("payment.refunded", "refund.completed"), PaymentRefundedPayload),
    "TicketIssued": (("ticket.issued",), TicketIssuedPayload),
    "FlightStatusChanged": (("flight.status.changed",), FlightStatusChangedPayload),
    "FlightDeparted": (("flight.departed",), FlightDepartedPayload),
    "FlightCompleted": (("flight.completed",), FlightCompletedPayload),
}

ALL_EVENT_ROUTES = {route for routes, _ in EVENTS.values() for route in routes}


async def process_event(envelope: EventEnvelope):
    return await ReportService().ingest_event(envelope)


async def process_event_message(message):
    try:
        body = json.loads(message.body)
        if not isinstance(body, dict) or not isinstance(body.get("eventType"), str):
            raise ValueError("Expected an event envelope")
        if body["eventType"] not in EVENTS:
            if message.routing_key in ALL_EVENT_ROUTES:
                raise ValueError("Reporting routing key has an unexpected eventType")
            # The configured '#' binding also delivers unrelated domain events.
            logger.info("Ignoring event outside reporting scope: %s", body["eventType"])
            await message.ack()
            return
        envelope = EventEnvelope.model_validate(body)
        routes, payload_schema = EVENTS[envelope.eventType]
        if message.routing_key not in routes:
            raise ValueError("Routing key does not match eventType")
        payload_schema.model_validate(envelope.payload)
        await process_event(envelope)
    except ProjectionPending:
        # The immutable event is durably journaled; the reconciler retries it.
        logger.info("Reporting event %s awaits metadata in processed_events", message.routing_key)
    except (ValueError, KeyError, TypeError):
        logger.warning("Invalid reporting event on %s; rejecting to DLQ", message.routing_key)
        await message.reject(requeue=False)
        return
    except Exception:
        logger.exception("Reporting event failed; retaining original message in DLQ")
        await message.reject(requeue=False)
        return
    await message.ack()


async def reconcile_pending_events():
    concurrency = asyncio.Semaphore(5)
    async def project(event):
        async with concurrency:
            try:
                await process_event(EventEnvelope.model_validate(event["envelope"]))
            except ProjectionPending:
                pass
            except Exception:
                logger.exception("Reporting event reconciliation failed; retaining pending event")
    async def project_route(event):
        async with concurrency:
            try:
                await ReportService().project_payment_route(event)
            except Exception:
                logger.exception("Route reconciliation failed; retaining payment in journal")
    while True:
        try:
            await asyncio.gather(*(project(event) for event in await ReportRepository().pending_events()))
            await asyncio.gather(*(project_route(event) for event in await ReportRepository().pending_route_events()))
        except Exception:
            logger.exception("Reporting reconciliation failed; pending events remain durable")
        await asyncio.sleep(5)


async def process_snapshot_rebuild_message(message):
    try:
        UUID(message.message_id)
        request = RebuildSnapshotRequest.model_validate_json(message.body)
    except (ValueError, TypeError, AttributeError):
        logger.warning("Invalid snapshot rebuild job; retaining original message in DLQ")
        await message.reject(requeue=False)
        return
    for attempt in range(3):
        try:
            count = await ReportService().rebuild_snapshot_periods(request)
        except (PyMongoError, ConnectionError, OSError):
            if attempt < 2:
                await asyncio.sleep(2 ** attempt)
                continue
            logger.exception("Snapshot rebuild job %s exhausted retries", message.message_id)
        except Exception:
            logger.exception("Snapshot rebuild job %s failed", message.message_id)
        else:
            await message.ack()
            logger.info("Snapshot rebuild job %s completed: %s snapshots", message.message_id, count)
            return
        await message.reject(requeue=False)
        return


async def start_consumer():
    while True:
        try:
            await rabbitmq.connect()
            queue = await rabbitmq.channel.get_queue("analytics.events.queue")
            await queue.consume(process_event_message)
            await rabbitmq.snapshot_queue.consume(process_snapshot_rebuild_message)
            logger.info("Analytics consumer registered on analytics.events.queue")
            await reconcile_pending_events()  # Robust queues restore consumers after reconnect.
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Cannot register Analytics consumer; retrying")
            await rabbitmq.close()
            await asyncio.sleep(5)

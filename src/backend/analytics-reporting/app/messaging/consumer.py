import asyncio
import json
import logging
from uuid import UUID
from pymongo.errors import PyMongoError

from app.messaging.connection import rabbitmq
from app.schemas.envelope import EventEnvelope
from app.schemas.report import (
    BookingCreatedPayload, FlightCompletedPayload, FlightDepartedPayload,
    FlightStatusChangedPayload, PaymentCompletedPayload, TicketIssuedPayload,
    RebuildSnapshotRequest,
)
from app.services.report_service import ReportService

logger = logging.getLogger(__name__)

EVENTS = {
    "BookingCreated": ("booking.created", BookingCreatedPayload),
    "PaymentCompleted": ("payment.completed", PaymentCompletedPayload),
    "TicketIssued": ("ticket.issued", TicketIssuedPayload),
    "FlightStatusChanged": ("flight.status.changed", FlightStatusChangedPayload),
    "FlightDeparted": ("flight.departed", FlightDepartedPayload),
    "FlightCompleted": ("flight.completed", FlightCompletedPayload),
}


async def process_event(envelope: EventEnvelope):
    # ponytail: Sprint 5 prepares transport only. The former projectors assumed missing
    # payload fields and had no persistent deduplication. Preserve the original
    # events in the broker's existing DLQ for replay after Sprint 7 integration.
    raise NotImplementedError(f"{envelope.eventType} projection awaits CQRS integration")


async def process_event_message(message):
    try:
        body = json.loads(message.body)
        if not isinstance(body, dict) or not isinstance(body.get("eventType"), str):
            raise ValueError("Expected an event envelope")
        if body["eventType"] not in EVENTS:
            if message.routing_key in {route for route, _ in EVENTS.values()}:
                raise ValueError("Reporting routing key has an unexpected eventType")
            # The configured '#' binding also delivers unrelated domain events.
            logger.info("Ignoring event outside reporting scope: %s", body["eventType"])
            await message.ack()
            return
        envelope = EventEnvelope.model_validate(body)
        route, payload_schema = EVENTS[envelope.eventType]
        if message.routing_key != route:
            raise ValueError("Routing key does not match eventType")
        payload_schema.model_validate(envelope.payload)
        await process_event(envelope)
    except NotImplementedError:
        logger.warning("Reporting projection pending; preserving %s in DLQ", message.routing_key)
        await message.reject(requeue=False)
        return
    except (ValueError, KeyError, TypeError):
        logger.warning("Invalid reporting event on %s; rejecting to DLQ", message.routing_key)
        await message.reject(requeue=False)
        return
    except Exception:
        logger.exception("Reporting event failed; retaining original message in DLQ")
        await message.reject(requeue=False)
        return
    await message.ack()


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
            await asyncio.Future()  # Robust queues restore consumers after reconnect.
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Cannot register Analytics consumer; retrying")
            await rabbitmq.close()
            await asyncio.sleep(5)

import asyncio
import json
import logging
from contextlib import suppress

from aio_pika.abc import AbstractIncomingMessage
from aio_pika.exceptions import AMQPException
from pymongo.errors import PyMongoError
from sqlalchemy.exc import SQLAlchemyError

from app.core.config import settings
from app.core.database import AsyncSessionLocal
from app.messaging.connection import rabbitmq_manager
from app.messaging.saga_handlers import (
    handle_apply_voucher,
    handle_restore_voucher,
    handle_award_points,
    handle_flight_completed,
    handle_user_registered,
)
from app.schemas.envelope import DomainEventEnvelope, EventEnvelope
from app.schemas.loyalty import AwardPointsCommandPayload, FlightCompletedPayload, UserRegisteredPayload
from app.schemas.voucher import ApplyVoucherCommandPayload, RestoreVoucherCommandPayload

logger = logging.getLogger("loyalty.consumer")

COMMANDS = {
    "ApplyVoucherCommand": ("loyalty.command.apply_voucher", ApplyVoucherCommandPayload),
    "RestoreVoucherCommand": ("loyalty.command.restore_voucher", RestoreVoucherCommandPayload),
    "AwardPointsCommand": ("loyalty.command.award_points", AwardPointsCommandPayload),
}


async def process_command_message(message: AbstractIncomingMessage):
    try:
        envelope = EventEnvelope.model_validate(json.loads(message.body))
        route, payload_schema = COMMANDS[envelope.eventType]
        if message.routing_key != route:
            raise ValueError("Routing key does not match eventType")
        payload_schema.model_validate(envelope.payload)
    except (ValueError, KeyError, TypeError):
        logger.warning("Invalid Saga command on %s; rejecting to DLQ", message.routing_key)
        await message.reject(requeue=False)
        return

    handlers = {
        "ApplyVoucherCommand": handle_apply_voucher,
        "RestoreVoucherCommand": handle_restore_voucher,
        "AwardPointsCommand": handle_award_points,
    }
    # AwardPoints also has a durable replay guard; its failures are retained in the DLQ.
    attempts = (settings.RABBITMQ_COMMAND_ATTEMPTS
                if envelope.eventType in ("ApplyVoucherCommand", "RestoreVoucherCommand") else 1)
    for attempt in range(attempts):
        try:
            async with AsyncSessionLocal() as session:
                await handlers[envelope.eventType](envelope.model_dump(mode="json", exclude_none=True), session)
        except (AMQPException, PyMongoError, SQLAlchemyError, ConnectionError, OSError) as error:
            logger.warning("Command %s sagaId=%s attempt=%s failed: %s",
                           envelope.commandId or envelope.eventId, envelope.sagaId,
                           attempt + 1, type(error).__name__)
            if attempt + 1 < attempts:
                await asyncio.sleep(settings.RABBITMQ_RETRY_DELAY * 2 ** attempt)
                continue
            await message.reject(requeue=False)
            return
        except Exception:
            logger.exception("Saga command failed; preserving original message in DLQ")
            await message.reject(requeue=False)
            return
        await message.ack()
        return


async def process_event_message(message: AbstractIncomingMessage):
    try:
        raw_body = json.loads(message.body)
        if isinstance(raw_body, dict) and raw_body.get("eventType") == "UserRegistered" and message.routing_key == "identity.user.registered":
            envelope = DomainEventEnvelope.model_validate(raw_body)
            UserRegisteredPayload.model_validate(envelope.payload)
            async with AsyncSessionLocal() as session:
                await handle_user_registered(envelope.model_dump(mode="json", exclude_none=True), session)
        else:
            envelope = EventEnvelope.model_validate(raw_body)
            if envelope.eventType == "FlightCompleted" and message.routing_key == "flight.completed":
                FlightCompletedPayload.model_validate(envelope.payload)
                async with AsyncSessionLocal() as session:
                    await handle_flight_completed(envelope.model_dump(mode="json", exclude_none=True), session)
            else:
                raise ValueError("Unexpected Loyalty domain event")
    except Exception:
        logger.exception("Cannot process Loyalty domain event on %s; retaining original message in DLQ", message.routing_key)
        await message.reject(requeue=False)
        return
    await message.ack()


async def start_consumers():
    while True:
        try:
            if not rabbitmq_manager._is_connected:
                await rabbitmq_manager.connect()
            channel = rabbitmq_manager.channel
            arguments = {"x-dead-letter-exchange": "aero.dlx", "x-dead-letter-routing-key": "dead-letter.loyalty"}
            commands_queue = await channel.declare_queue("loyalty.commands.queue", durable=True, arguments=arguments)
            events_queue = await channel.declare_queue("loyalty.events.queue", durable=True, arguments=arguments)
            await commands_queue.bind(rabbitmq_manager.commands_exchange, routing_key="loyalty.command.*")
            await events_queue.bind(rabbitmq_manager.events_exchange, routing_key="flight.completed")
            await events_queue.bind(rabbitmq_manager.events_exchange, routing_key="identity.user.registered")
            domain_events = await channel.declare_exchange("aero.events", type="topic", durable=True)
            await events_queue.bind(domain_events, routing_key="flight.completed")
            await events_queue.bind(domain_events, routing_key="identity.user.registered")
            await commands_queue.consume(process_command_message)
            await events_queue.consume(process_event_message)
            logger.info("Loyalty command/event consumers registered")
            await asyncio.Future()  # Robust queues restore consumers after reconnect.
        except asyncio.CancelledError:
            raise
        except Exception:
            logger.exception("Cannot register Loyalty consumers; retrying")
            with suppress(Exception):
                await rabbitmq_manager.close()
            await asyncio.sleep(2)

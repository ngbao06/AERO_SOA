import asyncio
import json
import logging
from aio_pika.abc import AbstractIncomingMessage
from app.messaging.connection import rabbitmq_manager
from app.core.database import AsyncSessionLocal
from app.messaging.saga_handlers import (
    handle_apply_voucher,
    handle_restore_voucher,
    handle_award_points,
    handle_flight_completed
)

logger = logging.getLogger("loyalty.consumer")

async def process_command_message(message: AbstractIncomingMessage):
    async with message.process(ignore_processed=True):
        routing_key = message.routing_key or ""
        try:
            body = json.loads(message.body.decode("utf-8"))
            logger.info(f"Received command [{routing_key}]: {body}")

            async with AsyncSessionLocal() as session:
                cmd_type = body.get("eventType") or body.get("command")
                if routing_key == "loyalty.command.apply_voucher" or cmd_type == "ApplyVoucherCommand":
                    await handle_apply_voucher(body, session)
                elif routing_key == "loyalty.command.restore_voucher" or cmd_type == "RestoreVoucherCommand":
                    await handle_restore_voucher(body, session)
                elif routing_key == "loyalty.command.award_points" or cmd_type == "AwardPointsCommand":
                    await handle_award_points(body, session)
                else:
                    logger.warning(f"Unhandled routing key in commands queue: {routing_key}")
        except Exception as e:
            logger.error(f"Error processing command message [{routing_key}]: {e}", exc_info=True)
            # Message will be rejected and sent to dead letter exchange aero.dlx
            await message.reject(requeue=False)

async def process_event_message(message: AbstractIncomingMessage):
    async with message.process(ignore_processed=True):
        routing_key = message.routing_key or ""
        try:
            body = json.loads(message.body.decode("utf-8"))
            logger.info(f"Received event [{routing_key}]: {body}")

            async with AsyncSessionLocal() as session:
                if routing_key == "flight.completed" or body.get("event") == "FlightCompleted":
                    await handle_flight_completed(body, session)
                else:
                    logger.info(f"Ignored non-relevant event: {routing_key}")
        except Exception as e:
            logger.error(f"Error processing event message [{routing_key}]: {e}", exc_info=True)
            await message.reject(requeue=False)

async def start_consumers():
    """
    Bắt đầu lắng nghe message từ loyalty.commands.queue và loyalty.events.queue
    """
    while not rabbitmq_manager._is_connected:
        await asyncio.sleep(2)
        if not rabbitmq_manager._is_connected:
            await rabbitmq_manager.connect()

    channel = rabbitmq_manager.channel
    try:
        commands_queue = await channel.get_queue("loyalty.commands.queue")
        await commands_queue.consume(process_command_message)
        logger.info("Consuming loyalty.commands.queue...")

        events_queue = await channel.get_queue("loyalty.events.queue")
        await events_queue.consume(process_event_message)
        logger.info("Consuming loyalty.events.queue...")
    except Exception as e:
        logger.error(f"Error while setting up consumers: {e}")

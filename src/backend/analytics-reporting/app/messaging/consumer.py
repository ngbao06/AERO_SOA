import logging
import json
import asyncio
import aio_pika
from datetime import datetime
from typing import Any
from app.messaging.connection import rabbitmq
from app.repositories.mongo.report_repository import ReportRepository

logger = logging.getLogger(__name__)

async def process_event(event_name: str, payload: dict[str, Any]):
    repo = ReportRepository()
    
    if event_name == "PaymentCompleted":
        # FIXME: (Sprint 7) Deduplicate by eventId to achieve idempotency
        # payload: eventId, paymentId, bookingId, amount
        amount = payload.get("amount", 0.0)
        today_str = datetime.utcnow().strftime("%Y-%m-%d")
        await repo.increment_daily_revenue(today_str, amount)
        logger.info(f"Updated daily_revenue for {today_str} with amount {amount}")

    elif event_name == "TicketIssued":
        # FIXME: (Sprint 7) Deduplicate by eventId to achieve idempotency
        # payload: eventId, ticketId, bookingId, pnrCode, (flightId should be there or in Booking)
        # Assuming payload contains flightId
        flight_id = payload.get("flightId")
        if flight_id:
            await repo.increment_sold_seats(flight_id, 1)
            logger.info(f"Incremented sold_seats for flight {flight_id}")

    elif event_name == "FlightStatusChanged":
        # payload: eventId, flightId, previousStatus, newStatus
        flight_id = payload.get("flightId")
        new_status = payload.get("newStatus")
        if flight_id and new_status:
            await repo.update_flight_status(flight_id, new_status)
            logger.info(f"Updated flight {flight_id} status to {new_status}")
            
    elif event_name == "FlightDeparted":
        flight_id = payload.get("flightId")
        if flight_id:
            await repo.update_flight_status(flight_id, "DEPARTED")
            logger.info(f"Updated flight {flight_id} status to DEPARTED")

    elif event_name == "FlightCompleted":
        flight_id = payload.get("flightId")
        if flight_id:
            await repo.update_flight_status(flight_id, "COMPLETED")
            logger.info(f"Updated flight {flight_id} status to COMPLETED")

    elif event_name == "BookingCreated":
        # payload: eventId, bookingId, sagaId, flightId, departureTime, totalSeats (optional details for init)
        flight_id = payload.get("flightId")
        departure_time_str = payload.get("departureTime")
        total_seats = payload.get("totalSeats")
        if not total_seats:
            logger.warning(f"BookingCreated event {payload.get('eventId')} missing totalSeats, using fallback 240. FIXME: CQRS deduplication and accurate seats.")
            total_seats = 240
        
        if flight_id and departure_time_str:
            # We initialize flight occupancy if not exist
            departure_time = datetime.fromisoformat(departure_time_str.replace("Z", "+00:00"))
            await repo.init_flight_occupancy(flight_id, departure_time, total_seats)
            logger.info(f"Initialized flight occupancy for flight {flight_id}")

async def start_consumer():
    if not rabbitmq.channel:
        logger.error("RabbitMQ channel is not open. Cannot start consumer.")
        return

    exchange = await rabbitmq.channel.declare_exchange(
        name="aero.saga.events",
        type=aio_pika.ExchangeType.TOPIC,
        durable=True
    )

    queue = await rabbitmq.channel.declare_queue(
        name="analytics_reporting_events_queue",
        durable=True
    )
    
    # Bind to relevant events
    events_to_bind = [
        "PaymentCompleted",
        "TicketIssued",
        "FlightStatusChanged",
        "FlightDeparted",
        "FlightCompleted",
        "BookingCreated"
    ]
    
    for event in events_to_bind:
        await queue.bind(exchange, routing_key=event)
    
    logger.info(f"Analytics Reporting Service is waiting for events on aero.saga.events exchange")

    async with queue.iterator() as queue_iter:
        async for message in queue_iter:
            try:
                event_name = message.routing_key
                body = message.body.decode()
                payload = json.loads(body)
                logger.info(f"Received event {event_name}: {payload}")
                await process_event(event_name, payload)
                await message.ack()
            except Exception as e:
                logger.error(f"Error processing event {message.routing_key}: {e}", exc_info=True)
                # Reject without requeue (to DLQ if configured)
                await message.reject(requeue=False)

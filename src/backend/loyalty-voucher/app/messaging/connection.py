import json
import logging
from contextlib import suppress
from typing import Optional
import aio_pika
from aio_pika.abc import AbstractRobustConnection, AbstractRobustChannel, AbstractExchange
from app.core.config import settings

logger = logging.getLogger("loyalty.messaging")

class RabbitMQManager:
    def __init__(self):
        self.connection: Optional[AbstractRobustConnection] = None
        self.channel: Optional[AbstractRobustChannel] = None
        self.events_exchange: Optional[AbstractExchange] = None
        self.commands_exchange: Optional[AbstractExchange] = None
        self._is_connected: bool = False

    async def connect(self):
        try:
            self.connection = await aio_pika.connect_robust(
                settings.rabbitmq_uri,
                timeout=5
            )
            self.channel = await self.connection.channel(publisher_confirms=True, on_return_raises=True)
            await self.channel.set_qos(prefetch_count=settings.RABBITMQ_PREFETCH)
            # Sprint 5 Saga topology is provisioned in shared broker definitions.
            self.events_exchange = await self.channel.declare_exchange(
                settings.RABBITMQ_SAGA_EVENTS_EXCHANGE, type=aio_pika.ExchangeType.TOPIC, durable=True
            )
            self.commands_exchange = await self.channel.declare_exchange(
                settings.RABBITMQ_SAGA_COMMANDS_EXCHANGE, type=aio_pika.ExchangeType.TOPIC, durable=True
            )
            self._is_connected = True
            logger.info("Connected to RabbitMQ successfully.")
        except Exception as e:
            self._is_connected = False
            with suppress(Exception):
                await self.close()
            logger.error("RabbitMQ connection failed (%s)", type(e).__name__)
            raise ConnectionError("Cannot initialize Loyalty Saga RabbitMQ connection") from e

    async def close(self):
        self._is_connected = False
        try:
            if self.connection and not self.connection.is_closed:
                await self.connection.close()
                logger.info("RabbitMQ connection closed.")
        finally:
            self.connection = self.channel = self.events_exchange = self.commands_exchange = None

    async def publish_event(self, routing_key: str, payload: dict):
        if not self._is_connected or not self.events_exchange:
            raise ConnectionError("RabbitMQ is not connected")
        try:
            message = aio_pika.Message(
                body=json.dumps(payload).encode("utf-8"),
                content_type="application/json",
                delivery_mode=aio_pika.DeliveryMode.PERSISTENT
            )
            confirmation = await self.events_exchange.publish(message, routing_key=routing_key, mandatory=True, timeout=5)
            if confirmation is False or confirmation is None:
                raise ConnectionError("RabbitMQ did not confirm the event")
            logger.info("Published %s eventId=%s sagaId=%s", routing_key, payload.get("eventId"), payload.get("sagaId"))
        except Exception as e:
            logger.error("Failed to publish %s: %s", routing_key, type(e).__name__)
            raise

rabbitmq_manager = RabbitMQManager()

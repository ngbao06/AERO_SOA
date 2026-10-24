import asyncio
import json
import logging
from typing import Optional, Any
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
            self.channel = await self.connection.channel()
            # Declare existing durable topic exchanges
            self.events_exchange = await self.channel.declare_exchange(
                "aero.saga.events", type=aio_pika.ExchangeType.TOPIC, durable=True
            )
            self.commands_exchange = await self.channel.declare_exchange(
                "aero.saga.commands", type=aio_pika.ExchangeType.TOPIC, durable=True
            )
            self._is_connected = True
            logger.info("Connected to RabbitMQ successfully.")
        except Exception as e:
            self._is_connected = False
            logger.warning(f"Could not connect to RabbitMQ: {e}. Messaging will retry in background.")

    async def close(self):
        if self.connection and not self.connection.is_closed:
            await self.connection.close()
            logger.info("RabbitMQ connection closed.")

    async def publish_event(self, routing_key: str, payload: dict):
        if not self._is_connected or not self.events_exchange:
            logger.warning(f"Cannot publish event '{routing_key}': RabbitMQ is not connected.")
            return
        try:
            message = aio_pika.Message(
                body=json.dumps(payload).encode("utf-8"),
                content_type="application/json",
                delivery_mode=aio_pika.DeliveryMode.PERSISTENT
            )
            await self.events_exchange.publish(message, routing_key=routing_key)
            logger.info(f"Published event '{routing_key}': {payload}")
        except Exception as e:
            logger.error(f"Failed to publish event '{routing_key}': {e}")

rabbitmq_manager = RabbitMQManager()

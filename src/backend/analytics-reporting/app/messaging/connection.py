import aio_pika
import logging
import asyncio
import json
import uuid
from app.core.config import settings

logger = logging.getLogger(__name__)

class RabbitMQConnection:
    def __init__(self):
        self.connection = None
        self.channel = None
        self.snapshot_queue = None
        self.reconnect_delay = 5

    async def connect(self):
        while True:
            try:
                self.connection = await aio_pika.connect_robust(
                    settings.RABBITMQ_URL,
                    client_properties={"connection_name": "analytics-reporting-service"}
                )
                self.channel = await self.connection.channel(publisher_confirms=True, on_return_raises=True)
                await self.channel.set_qos(prefetch_count=settings.RABBITMQ_PREFETCH)
                self.snapshot_queue = await self.channel.declare_queue(
                    settings.RABBITMQ_SNAPSHOT_QUEUE, durable=True,
                    arguments={"x-dead-letter-exchange": "aero.dlx",
                               "x-dead-letter-routing-key": "dead-letter.analytics"},
                )
                logger.info("Successfully connected to RabbitMQ")
                break
            except Exception as e:
                logger.warning("RabbitMQ connection failed (%s); retrying in %ss", type(e).__name__, self.reconnect_delay)
                await self.close()
                await asyncio.sleep(self.reconnect_delay)

    async def close(self):
        try:
            if self.connection and not self.connection.is_closed:
                await self.connection.close()
                logger.info("RabbitMQ connection closed")
        finally:
            self.connection = self.channel = self.snapshot_queue = None

    async def enqueue_snapshot_rebuild(self, payload: dict) -> str:
        if (self.connection is None or self.connection.is_closed or self.channel is None
                or self.channel.is_closed or self.snapshot_queue is None):
            raise ConnectionError("RabbitMQ snapshot queue is not connected")
        job_id = str(uuid.uuid4())
        confirmed = await self.channel.default_exchange.publish(
            aio_pika.Message(body=json.dumps(payload).encode("utf-8"), message_id=job_id,
                             content_type="application/json", delivery_mode=aio_pika.DeliveryMode.PERSISTENT),
            routing_key=settings.RABBITMQ_SNAPSHOT_QUEUE, mandatory=True, timeout=5,
        )
        if confirmed is None or confirmed is False:
            raise ConnectionError("Snapshot rebuild job was not confirmed by RabbitMQ")
        return job_id

rabbitmq = RabbitMQConnection()

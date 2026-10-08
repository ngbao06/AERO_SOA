import aio_pika
import logging
import asyncio
from app.core.config import settings

logger = logging.getLogger(__name__)

class RabbitMQConnection:
    def __init__(self):
        self.connection = None
        self.channel = None
        self.reconnect_delay = 5

    async def connect(self):
        while True:
            try:
                self.connection = await aio_pika.connect_robust(
                    settings.RABBITMQ_URL,
                    client_properties={"connection_name": "analytics-reporting-service"}
                )
                self.channel = await self.connection.channel()
                logger.info("Successfully connected to RabbitMQ")
                break
            except Exception as e:
                logger.error(f"Failed to connect to RabbitMQ: {e}. Retrying in {self.reconnect_delay} seconds...")
                await asyncio.sleep(self.reconnect_delay)

    async def close(self):
        if self.connection and not self.connection.is_closed:
            await self.connection.close()
            logger.info("RabbitMQ connection closed")

rabbitmq = RabbitMQConnection()

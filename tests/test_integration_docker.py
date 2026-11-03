import asyncio
import socket

import pytest


def is_service_port_open(host: str, port: int, timeout: float = 1.0) -> bool:
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except (OSError, ConnectionRefusedError):
        return False


@pytest.mark.integration
@pytest.mark.asyncio
async def test_live_docker_postgresql_connectivity():
    if not is_service_port_open("127.0.0.1", 5432):
        pytest.skip("PostgreSQL (127.0.0.1:5432) is not running in Docker.")

    import asyncpg
    conn = await asyncpg.connect("postgresql://postgres:postgres_dev_root_secret@127.0.0.1:5432/flight_db")
    version = await conn.fetchval("SELECT version();")
    assert "PostgreSQL" in version
    await conn.close()


@pytest.mark.integration
@pytest.mark.asyncio
async def test_live_docker_redis_connectivity():
    if not is_service_port_open("127.0.0.1", 6379):
        pytest.skip("Redis (127.0.0.1:6379) is not running in Docker.")

    import redis.asyncio as aioredis
    r = aioredis.from_url("redis://127.0.0.1:6379/0", decode_responses=True)
    pong = await r.ping()
    assert pong is True
    if hasattr(r, "aclose"):
        await r.aclose()
    elif hasattr(r, "close"):
        res = r.close()
        if asyncio.iscoroutine(res):
            await res


@pytest.mark.integration
@pytest.mark.asyncio
async def test_live_docker_rabbitmq_connectivity():
    if not is_service_port_open("127.0.0.1", 5672):
        pytest.skip("RabbitMQ (127.0.0.1:5672) is not running in Docker.")

    import aio_pika
    connection = await aio_pika.connect_robust("amqp://aero_admin:rabbit_dev_secret_123@127.0.0.1:5672/")
    assert connection.is_closed is False
    await connection.close()

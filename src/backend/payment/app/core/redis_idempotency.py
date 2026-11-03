from typing import Optional

import redis.asyncio as aioredis

from src.backend.payment.app.core.config import settings

_redis_client: Optional[aioredis.Redis] = None


def get_redis_client() -> aioredis.Redis:
    global _redis_client
    if _redis_client is None:
        _redis_client = aioredis.from_url(
            settings.REDIS_URL,
            decode_responses=True,
            socket_timeout=5.0,
        )
    return _redis_client


async def check_and_set_idempotency(
    idempotency_key: str,
    payment_id: str,
    ttl: int = 86400,
) -> Optional[str]:
    """
    Checks if idempotency key exists.
    If exists, returns the associated payment_id or payload string.
    If not, sets key with payment_id (if non-empty) and TTL (24h default) and returns None.
    """
    if not idempotency_key:
        return None
    r = get_redis_client()
    key = f"idempotency:payment:{idempotency_key}"
    existing = await r.get(key)
    if existing:
        return existing
    if payment_id:
        await r.set(key, payment_id, ex=ttl)
    return None

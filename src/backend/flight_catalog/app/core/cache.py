import json
from typing import Any, Optional

import redis.asyncio as aioredis

from src.backend.flight_catalog.app.core.config import settings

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


CACHE_TTL_FLIGHT_SEARCH = 90  # Seconds (Contract requires 60-120s)


async def get_cached_search(cache_key: str) -> Optional[Any]:
    try:
        r = get_redis_client()
        data = await r.get(f"cache:flight_search:{cache_key}")
        if data:
            return json.loads(data)
    except Exception:
        pass
    return None


async def set_cached_search(cache_key: str, data: Any, ttl: int = CACHE_TTL_FLIGHT_SEARCH) -> None:
    try:
        r = get_redis_client()
        await r.set(f"cache:flight_search:{cache_key}", json.dumps(data), ex=ttl)
    except Exception:
        pass


async def invalidate_flight_search_cache() -> None:
    try:
        r = get_redis_client()
        keys = await r.keys("cache:flight_search:*")
        if keys:
            await r.delete(*keys)
    except Exception:
        pass

from typing import Optional

import redis.asyncio as aioredis

from src.backend.identity_notification.app.core.config import settings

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


async def store_refresh_token(user_id: str, refresh_token: str, ttl_days: int = 7) -> None:
    r = get_redis_client()
    key = f"refresh_token:{user_id}"
    await r.set(key, refresh_token, ex=ttl_days * 86400)


async def is_refresh_token_valid(user_id: str, refresh_token: str) -> bool:
    r = get_redis_client()
    key = f"refresh_token:{user_id}"
    stored = await r.get(key)
    return stored == refresh_token


async def revoke_refresh_token(user_id: str) -> None:
    r = get_redis_client()
    key = f"refresh_token:{user_id}"
    await r.delete(key)


async def blacklist_token(token: str, ttl_seconds: int = 900, jti: Optional[str] = None) -> None:
    r = get_redis_client()
    key = f"blacklist:token:{token}"
    await r.set(key, "revoked", ex=ttl_seconds)
    if jti:
        await r.set(f"blacklist:jti:{jti}", "revoked", ex=ttl_seconds)


async def is_token_blacklisted(token: str, jti: Optional[str] = None) -> bool:
    r = get_redis_client()
    key = f"blacklist:token:{token}"
    res = await r.get(key)
    if res is not None:
        return True
    if jti:
        res_jti = await r.get(f"blacklist:jti:{jti}")
        if res_jti is not None:
            return True
    return False

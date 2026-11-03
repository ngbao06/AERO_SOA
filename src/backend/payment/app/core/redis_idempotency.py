from typing import Optional, Tuple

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


async def claim_idempotency_key(
    idempotency_key: str,
    ttl: int = 86400,
) -> Tuple[bool, Optional[str]]:
    """
    Atomically claims an idempotency key using Redis SET NX EX.
    Returns:
        (True, None) if key was successfully claimed (caller can proceed).
        (False, cached_value) if key already exists (in processing or completed).
    """
    if not idempotency_key:
        return True, None
    r = get_redis_client()
    key = f"idempotency:payment:{idempotency_key}"
    # Atomically acquire lock with PROCESSING sentinel
    acquired = await r.set(key, "PROCESSING", ex=ttl, nx=True)
    if acquired:
        return True, None

    existing = await r.get(key)
    return False, existing


async def save_idempotency_result(
    idempotency_key: str,
    result_json: str,
    ttl: int = 86400,
) -> None:
    """Updates the claimed idempotency key with the final JSON result payload."""
    if not idempotency_key:
        return
    r = get_redis_client()
    key = f"idempotency:payment:{idempotency_key}"
    await r.set(key, result_json, ex=ttl)


async def release_idempotency_claim(idempotency_key: str) -> None:
    """Releases the idempotency claim on failure so the client can safely retry."""
    if not idempotency_key:
        return
    r = get_redis_client()
    key = f"idempotency:payment:{idempotency_key}"
    val = await r.get(key)
    if val == "PROCESSING":
        await r.delete(key)


async def check_and_set_idempotency(
    idempotency_key: str,
    payment_id: str,
    ttl: int = 86400,
) -> Optional[str]:
    """Backward-compatible helper using atomic claim."""
    if not idempotency_key:
        return None
    claimed, existing = await claim_idempotency_key(idempotency_key, ttl=ttl)
    if not claimed:
        return existing
    if payment_id:
        await save_idempotency_result(idempotency_key, payment_id, ttl=ttl)
    return None

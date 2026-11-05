import json
from typing import Any, Dict, List, Optional

import redis.asyncio as aioredis

from src.backend.booking_seat.app.core.config import settings
from src.backend.shared.exceptions.base import AppException, ErrorCode
from src.backend.shared.public_id import generate_lock_id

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


# Lua script for atomic release of seat locks
LUA_RELEASE_LOCK = """
if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
else
    return 0
end
"""


async def acquire_seat_locks(
    flight_id: str,
    seat_numbers: List[str],
    ttl: int = 300,
    user_id: Optional[str] = None,
) -> str:
    """
    Acquires distributed locks for given seats on a flight.
    Uses Redis SET NX EX with 300s TTL.
    Saves mapping lockId -> (flightId, seatNumbers, userId) in Redis.
    Returns lock_token (lock_id).
    Raises 409 SEAT_ALREADY_LOCKED if any seat is already locked.
    """
    lock_id = generate_lock_id()
    r = get_redis_client()
    locked_keys = []

    for seat in seat_numbers:
        key = f"lock:seat:{flight_id}:{seat}"
        success = await r.set(key, lock_id, ex=ttl, nx=True)
        if not success:
            for prev_key in locked_keys:
                await r.eval(LUA_RELEASE_LOCK, 1, prev_key, lock_id)
            raise AppException(
                code=ErrorCode.SEAT_ALREADY_LOCKED,
                message=f"Seat {seat} on flight {flight_id} is already locked by another customer.",
                status_code=409,
            )
        locked_keys.append(key)

    # Store mapping lockId -> (flightId, seatNumbers, userId)
    info_key = f"lock_info:{lock_id}"
    info_data = {
        "flightId": flight_id,
        "seatNumbers": seat_numbers,
        "userId": user_id,
    }
    await r.set(info_key, json.dumps(info_data), ex=ttl)

    return lock_id


async def release_seat_lock(flight_id: str, seat_number: str, lock_id: str) -> bool:
    r = get_redis_client()
    key = f"lock:seat:{flight_id}:{seat_number}"
    res = await r.eval(LUA_RELEASE_LOCK, 1, key, lock_id)
    return bool(res)


async def release_lock_by_id(lock_id: str, user_id: Optional[str] = None) -> Dict[str, Any]:
    """
    Releases all seats associated with lock_id using the stored Redis mapping.
    Verifies user_id ownership if provided.
    Raises 409 SEAT_LOCK_EXPIRED if lock does not exist or has expired.
    Raises 403 FORBIDDEN if lock belongs to another user.
    """
    r = get_redis_client()
    info_key = f"lock_info:{lock_id}"
    info_raw = await r.get(info_key)
    if not info_raw:
        raise AppException(
            code=ErrorCode.SEAT_LOCK_EXPIRED,
            message=f"Lock {lock_id} does not exist or has expired.",
            status_code=409,
        )

    info_data = json.loads(info_raw) if isinstance(info_raw, str) else info_raw
    lock_owner = info_data.get("userId")
    if user_id and lock_owner and user_id != lock_owner:
        raise AppException(
            code=ErrorCode.FORBIDDEN,
            message="Access forbidden. You do not own this seat lock.",
            status_code=403,
        )

    flight_id = info_data.get("flightId")
    seat_numbers = info_data.get("seatNumbers", [])

    for seat in seat_numbers:
        key = f"lock:seat:{flight_id}:{seat}"
        await r.eval(LUA_RELEASE_LOCK, 1, key, lock_id)

    await r.delete(info_key)
    return {
        "flightId": flight_id,
        "seatNumbers": seat_numbers,
    }

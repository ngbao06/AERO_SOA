import os
import time
from typing import Any, Dict, List, Optional
from unittest.mock import AsyncMock, MagicMock

import pytest

os.environ.setdefault("INTERNAL_SERVICE_SECRET", "dev-internal-service-secret-aero-2026")

from src.backend.booking_seat.app.core.database import get_db_session as booking_get_db
from src.backend.booking_seat.app.main import app as booking_app
from src.backend.flight_catalog.app.core.database import get_db_session as flight_get_db
from src.backend.flight_catalog.app.main import app as flight_app
from src.backend.identity_notification.app.core.database import get_db_session as identity_get_db
from src.backend.identity_notification.app.main import app as identity_app
from src.backend.loyalty_voucher.app.core.database import get_db_session as loyalty_get_db
from src.backend.loyalty_voucher.app.main import app as loyalty_app
from src.backend.payment.app.core.database import get_db_session as payment_get_db
from src.backend.payment.app.main import app as payment_app


class MockRedis:
    def __init__(self):
        self.store: Dict[str, bytes] = {}
        self.expires: Dict[str, float] = {}

    async def get(self, key: str) -> Optional[Any]:
        if key in self.expires and time.time() > self.expires[key]:
            self.store.pop(key, None)
            self.expires.pop(key, None)
            return None
        val = self.store.get(key)
        if isinstance(val, bytes):
            return val.decode("utf-8")
        return val

    async def set(
        self,
        key: str,
        value: Any,
        ex: Optional[int] = None,
        nx: bool = False,
    ) -> bool:
        if nx and key in self.store:
            if key in self.expires and time.time() > self.expires[key]:
                pass
            else:
                return False
        if isinstance(value, bytes):
            self.store[key] = value
        else:
            self.store[key] = str(value).encode("utf-8")

        if ex:
            self.expires[key] = time.time() + ex
        elif key in self.expires:
            del self.expires[key]
        return True

    async def delete(self, *keys: str) -> int:
        count = 0
        for k in keys:
            if k in self.store:
                del self.store[k]
                self.expires.pop(k, None)
                count += 1
        return count

    async def keys(self, pattern: str = "*") -> List[str]:
        return list(self.store.keys())

    async def eval(self, script: str, numkeys: int, *keys_and_args: Any) -> int:
        if not keys_and_args:
            return 0
        key = str(keys_and_args[0])
        arg = str(keys_and_args[1]) if len(keys_and_args) > 1 else ""
        val = await self.get(key)
        if val is not None:
            val_str = val if isinstance(val, str) else val.decode("utf-8")
            if val_str == arg:
                await self.delete(key)
                return 1
        return 0

    async def ping(self) -> bool:
        return True


class MockMongoCursor:
    def __init__(self, data: List[Dict[str, Any]]):
        self._data = data

    def limit(self, n: int):
        self._data = self._data[:n]
        return self

    async def to_list(self, length: Optional[int] = None) -> List[Dict[str, Any]]:
        if length is not None:
            return self._data[:length]
        return self._data


class MockMongoCollection:
    def __init__(self, sample_data: Optional[List[Dict[str, Any]]] = None):
        self._data = sample_data or []

    def find(self, query: Optional[Dict[str, Any]] = None):
        return MockMongoCursor(list(self._data))

    def aggregate(self, pipeline: List[Dict[str, Any]]):
        return MockMongoCursor(list(self._data))


class MockMongoDatabase:
    def __init__(self):
        self.daily_revenue = MockMongoCollection(
            [
                {
                    "date": "2026-10-15",
                    "total_revenue": 14280500000.0,
                    "successful_bookings": 1428,
                    "sold_seats": 5820,
                    "total_seats": 6840,
                }
            ]
        )
        self.airline_revenue = MockMongoCollection(
            [
                {
                    "airline_name": "Vietnam Airlines",
                    "total_revenue": 12500000000.0,
                    "bookings_count": 1250,
                    "date": "2026-09-05",
                },
                {
                    "airline_name": "VietJet Air",
                    "total_revenue": 8200000000.0,
                    "bookings_count": 910,
                    "date": "2026-09-06",
                },
            ]
        )
        self.route_popularity = MockMongoCollection(
            [
                {"route_key": "SGN-HAN", "total_revenue": 8500000000.0, "bookings_count": 850},
                {"route_key": "HAN-DAD", "total_revenue": 4200000000.0, "bookings_count": 450},
            ]
        )
        self.flight_occupancy = MockMongoCollection(
            [
                {"flight_id": "flight_test_1", "sold_seats": 150, "total_seats": 180},
            ]
        )
        self.report_snapshots = MockMongoCollection(
            [
                {
                    "snapshot_type": "DAILY",
                    "period_start": "2026-10-01T00:00:00Z",
                    "period_end": "2026-10-02T00:00:00Z",
                    "generated_at": "2026-10-02T01:00:00Z",
                    "metrics": {"revenue": 1195000000, "bookings": 112, "loadFactor": 0.88},
                }
            ]
        )

    def __getattr__(self, name: str) -> MockMongoCollection:
        coll = MockMongoCollection([])
        setattr(self, name, coll)
        return coll


class MockConnectionContext:
    async def __aenter__(self):
        conn = MagicMock()
        conn.execute = AsyncMock()
        return conn

    async def __aexit__(self, exc_type, exc_val, exc_tb):
        pass


class DummyAsyncSession:
    _store: List[Any] = []
    _next_id = 1

    def add(self, instance: Any) -> None:
        if hasattr(instance, "id") and not instance.id:
            instance.id = DummyAsyncSession._next_id
            DummyAsyncSession._next_id += 1
        DummyAsyncSession._store.append(instance)

    async def flush(self) -> None:
        pass

    async def commit(self) -> None:
        pass

    async def rollback(self) -> None:
        pass

    async def refresh(self, instance: Any) -> None:
        if hasattr(instance, "id") and not instance.id:
            instance.id = DummyAsyncSession._next_id
            DummyAsyncSession._next_id += 1

    async def execute(self, stmt: Any) -> Any:
        params = {}
        if hasattr(stmt, "compile"):
            try:
                params = stmt.compile().params or {}
            except Exception:
                params = {}

        param_values = list(params.values())

        target_entity = None
        if hasattr(stmt, "column_descriptions") and stmt.column_descriptions:
            target_entity = stmt.column_descriptions[0].get("entity")

        matched = []
        for obj in DummyAsyncSession._store:
            if target_entity is not None and not isinstance(obj, target_entity):
                continue
            if param_values:
                for pv in param_values:
                    if pv is None:
                        continue
                    if getattr(obj, "email", None) == pv:
                        matched.append(obj)
                        break
                    elif getattr(obj, "id", None) == pv or str(getattr(obj, "id", None)) == str(pv):
                        matched.append(obj)
                        break
                    elif getattr(obj, "flight_id", None) == pv or str(
                        getattr(obj, "flight_id", None)
                    ) == str(pv):
                        matched.append(obj)
                        break
                    elif getattr(obj, "code", None) == pv:
                        matched.append(obj)
                        break

        class DummyResult:
            def scalar(self):
                return len(matched)

            def scalars(self):
                return self

            def first(self):
                return matched[-1] if matched else None

            def all(self):
                return list(matched)

        return DummyResult()

    async def scalars(self, stmt: Any) -> Any:
        res = await self.execute(stmt)
        return res.scalars()


async def override_get_db_session():
    yield DummyAsyncSession()


@pytest.fixture(autouse=True)
def override_app_dependencies():
    identity_app.dependency_overrides[identity_get_db] = override_get_db_session
    flight_app.dependency_overrides[flight_get_db] = override_get_db_session
    booking_app.dependency_overrides[booking_get_db] = override_get_db_session
    payment_app.dependency_overrides[payment_get_db] = override_get_db_session
    loyalty_app.dependency_overrides[loyalty_get_db] = override_get_db_session

    yield

    identity_app.dependency_overrides.clear()
    flight_app.dependency_overrides.clear()
    booking_app.dependency_overrides.clear()
    payment_app.dependency_overrides.clear()
    loyalty_app.dependency_overrides.clear()


@pytest.fixture(autouse=True)
def mock_redis_globally(monkeypatch):
    mock_redis_instance = MockRedis()

    def get_mock(*args, **kwargs):
        return mock_redis_instance

    try:
        import redis.asyncio as aioredis

        monkeypatch.setattr(aioredis, "from_url", get_mock)
    except Exception:
        pass

    for mod in [
        "src.backend.identity_notification.app.core.redis_client",
        "src.backend.identity_notification.app.services.auth_service",
        "src.backend.booking_seat.app.core.redis_lock",
        "src.backend.booking_seat.app.services.seat_service",
        "src.backend.booking_seat.app.services.booking_service",
        "src.backend.payment.app.core.redis_idempotency",
        "src.backend.flight_catalog.app.core.cache",
    ]:
        try:
            monkeypatch.setattr(f"{mod}.get_redis_client", get_mock)
        except Exception:
            pass

    return mock_redis_instance


@pytest.fixture(autouse=True)
def mock_mongo_globally(monkeypatch):
    mock_db = MockMongoDatabase()

    def get_mock_db():
        return mock_db

    for target in [
        "src.backend.analytics_reporting.app.core.database.get_analytics_db",
        "src.backend.analytics_reporting.app.services.report_service.get_analytics_db",
    ]:
        try:
            monkeypatch.setattr(target, get_mock_db)
        except Exception:
            pass
    return mock_db


@pytest.fixture(autouse=True)
def mock_db_engine_connect(monkeypatch):
    from sqlalchemy.ext.asyncio import AsyncEngine

    monkeypatch.setattr(
        AsyncEngine, "connect", lambda self, *args, **kwargs: MockConnectionContext()
    )

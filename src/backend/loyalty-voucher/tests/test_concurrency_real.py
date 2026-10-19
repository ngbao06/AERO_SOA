import pytest
import asyncio
import uuid
from decimal import Decimal
from datetime import datetime, timezone, timedelta
from fastapi import HTTPException

from sqlalchemy.pool import NullPool
from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession
from app.core.config import settings
from app.models import Base
from app.models.postgres_models import Voucher, VoucherStatusEnum, DiscountTypeEnum
from app.repositories.postgres.voucher_repository import VoucherRepository
from app.services.voucher_service import VoucherService
from app.schemas.voucher import ApplyVoucherRequest, RestoreVoucherRequest

test_engine = create_async_engine(settings.postgres_uri, poolclass=NullPool)
TestSessionLocal = async_sessionmaker(bind=test_engine, class_=AsyncSession, expire_on_commit=False)

@pytest.mark.asyncio
async def test_real_concurrency_two_concurrent_bookings_on_same_voucher():
    """
    BLOCKER-04: Non-mocked Concurrency Test on real PostgreSQL.
    Two concurrent transactions attempt to apply the exact same voucher to two different bookings.
    Expected: Exactly one succeeds (status=USED) and exactly one is rejected with 422.
    """
    voucher_code = f"RACE_{uuid.uuid4().hex[:8].upper()}"
    booking_a = uuid.uuid4()
    booking_b = uuid.uuid4()

    # Step 1: Insert clean test voucher into PostgreSQL
    async with TestSessionLocal() as session:
        repo = VoucherRepository(session)
        voucher = Voucher(
            id=uuid.uuid4(),
            code=voucher_code,
            discount_type=DiscountTypeEnum.PERCENT,
            discount_value=Decimal("15.00"),
            status=VoucherStatusEnum.AVAILABLE,
            expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            owner_user_id=None
        )
        await repo.create(voucher)
        await session.commit()

    # Step 2: Define concurrent apply coroutines using two separate DB sessions/transactions
    async def try_apply(booking_id: uuid.UUID):
        async with TestSessionLocal() as sess:
            repo = VoucherRepository(sess)
            service = VoucherService(repo)
            dto = ApplyVoucherRequest(
                code=voucher_code,
                bookingId=booking_id
            )
            return await service.apply_voucher(dto, current_user_id=None)

    # Step 3: Run both concurrently with asyncio.gather
    results = await asyncio.gather(
        try_apply(booking_a),
        try_apply(booking_b),
        return_exceptions=True
    )

    successes = [r for r in results if isinstance(r, dict) and r.get("status") == "USED"]
    failures = [r for r in results if isinstance(r, HTTPException) and r.status_code == 422]

    # Verify acceptance criteria: Exactly one success and exactly one rejection
    assert len(successes) == 1, f"Expected exactly 1 success, got {len(successes)}"
    assert len(failures) == 1, f"Expected exactly 1 failure, got {len(failures)}"

    winning_booking = successes[0]["booking_id"]
    assert winning_booking in (booking_a, booking_b)

    # Verify persistent state in PostgreSQL and cleanup
    async with TestSessionLocal() as session:
        repo = VoucherRepository(session)
        saved = await repo.get_by_code(voucher_code)
        assert saved.status == VoucherStatusEnum.USED
        assert saved.used_by_booking_id == winning_booking
        await session.delete(saved)
        await session.commit()

@pytest.mark.asyncio
async def test_real_idempotent_apply():
    """
    BLOCKER-06: Idempotent apply test.
    When the same booking retries applying an already USED voucher, it must return 200 OK
    with identical discount details instead of failing.
    """
    voucher_code = f"IDEM_{uuid.uuid4().hex[:8].upper()}"
    booking_id = uuid.uuid4()

    async with TestSessionLocal() as session:
        repo = VoucherRepository(session)
        voucher = Voucher(
            id=uuid.uuid4(),
            code=voucher_code,
            discount_type=DiscountTypeEnum.FIXED,
            discount_value=Decimal("50000.00"),
            status=VoucherStatusEnum.AVAILABLE,
            expires_at=datetime.now(timezone.utc) + timedelta(days=7),
            owner_user_id=None
        )
        await repo.create(voucher)
        await session.commit()

    async with TestSessionLocal() as session:
        service = VoucherService(VoucherRepository(session))
        dto = ApplyVoucherRequest(
            code=voucher_code,
            bookingId=booking_id
        )
        # First call: applies voucher
        res1 = await service.apply_voucher(dto, current_user_id=None)
        assert res1["status"] == "USED"
        assert res1["discount_value"] == Decimal("50000.00")
        assert res1["discount_type"] == "FIXED"

    # Second call (retry with same booking ID): must succeed idempotently
    async with TestSessionLocal() as session:
        service = VoucherService(VoucherRepository(session))
        dto = ApplyVoucherRequest(
            code=voucher_code,
            bookingId=booking_id
        )
        res2 = await service.apply_voucher(dto, current_user_id=None)
        assert res2["status"] == "USED"
        assert res2["discount_value"] == Decimal("50000.00")
        assert res2["discount_type"] == "FIXED"

        # Cleanup
        repo = VoucherRepository(session)
        v = await repo.get_by_code(voucher_code)
        if v:
            await session.delete(v)
            await session.commit()

@pytest.mark.asyncio
async def test_real_restore_validation_and_idempotency():
    """
    BLOCKER-05 & BLOCKER-06: Restore validation:
    - Wrong booking ID rejected with 422.
    - Correct booking ID restores voucher to AVAILABLE.
    - Retry restore is idempotent (succeeds without error).
    """
    voucher_id = uuid.uuid4()
    correct_booking = uuid.uuid4()
    wrong_booking = uuid.uuid4()

    async with TestSessionLocal() as session:
        repo = VoucherRepository(session)
        voucher = Voucher(
            id=voucher_id,
            code=f"REST_{uuid.uuid4().hex[:8].upper()}",
            discount_type=DiscountTypeEnum.PERCENT,
            discount_value=Decimal("20.00"),
            status=VoucherStatusEnum.USED,
            used_by_booking_id=correct_booking,
            used_at=datetime.now(timezone.utc),
            expires_at=datetime.now(timezone.utc) + timedelta(days=5),
            owner_user_id=None
        )
        await repo.create(voucher)
        await session.commit()

    # 1. Attempt restore with wrong booking ID -> must be rejected with 422
    async with TestSessionLocal() as session:
        service = VoucherService(VoucherRepository(session))
        with pytest.raises(HTTPException) as exc:
            await service.restore_voucher_internal(voucher_id, booking_id=wrong_booking)
        assert exc.value.status_code == 422

    # 2. Restore with correct booking ID -> succeeds, status becomes AVAILABLE
    async with TestSessionLocal() as session:
        service = VoucherService(VoucherRepository(session))
        restored = await service.restore_voucher_internal(voucher_id, booking_id=correct_booking)
        assert restored.status == VoucherStatusEnum.AVAILABLE
        assert restored.used_by_booking_id is None

    # 3. Retry restore with same booking ID -> idempotent success
    async with TestSessionLocal() as session:
        service = VoucherService(VoucherRepository(session))
        retried = await service.restore_voucher_internal(voucher_id, booking_id=correct_booking)
        assert retried.status == VoucherStatusEnum.AVAILABLE

@pytest.mark.asyncio
async def test_real_restore_expired_voucher_transitions_to_expired():
    """
    BLOCKER-05: Saga compensation rule:
    If a voucher has expired, restore MUST transition it to EXPIRED, never AVAILABLE.
    (Database_Design.md:941 & Saga_Transaction_Flow.md:174)
    """
    voucher_id = uuid.uuid4()
    booking_id = uuid.uuid4()

    # Insert a voucher that expired 2 hours ago but was marked USED
    async with TestSessionLocal() as session:
        repo = VoucherRepository(session)
        voucher = Voucher(
            id=voucher_id,
            code=f"EXP_{uuid.uuid4().hex[:8].upper()}",
            discount_type=DiscountTypeEnum.PERCENT,
            discount_value=Decimal("10.00"),
            status=VoucherStatusEnum.USED,
            used_by_booking_id=booking_id,
            used_at=datetime.now(timezone.utc) - timedelta(hours=3),
            expires_at=datetime.now(timezone.utc) - timedelta(hours=2),
            owner_user_id=None
        )
        await repo.create(voucher)
        await session.commit()

    async with TestSessionLocal() as session:
        service = VoucherService(VoucherRepository(session))
        restored = await service.restore_voucher_internal(voucher_id, booking_id=booking_id)
        # Must transition to EXPIRED, NOT AVAILABLE
        assert restored.status == VoucherStatusEnum.EXPIRED
        assert restored.used_by_booking_id is None

def test_restore_auth_protection():
    """
    BLOCKER-01: Verify internal authentication requirement on restore endpoint.
    - External caller is rejected with 403 Forbidden.
    - Caller with ONLY X-Internal-Service: true (without credentials) is rejected with 403.
    - Internal caller with valid credentials (X-Internal-Key: aero-internal-secret) is allowed through.
    """
    from fastapi.testclient import TestClient
    from app.main import app

    client = TestClient(app)
    fake_id = str(uuid.uuid4())

    # 1. External request (no internal header) -> 403 FORBIDDEN
    res_unauthorized = client.post(
        f"/api/v1/vouchers/{fake_id}/restore",
        headers={"User-Agent": "ExternalBrowser/1.0"}
    )
    assert res_unauthorized.status_code == 403
    data = res_unauthorized.json()
    assert data["success"] is False
    assert data["error"]["code"] == "FORBIDDEN"

    # 2. Reject caller with ONLY X-Internal-Service: true marker without valid credentials -> 403 FORBIDDEN
    res_marker_only = client.post(
        f"/api/v1/vouchers/{fake_id}/restore",
        headers={"X-Internal-Service": "true", "User-Agent": "ExternalBrowser/1.0"}
    )
    assert res_marker_only.status_code == 403
    data_marker = res_marker_only.json()
    assert data_marker["success"] is False
    assert data_marker["error"]["code"] == "FORBIDDEN"

    # 3. Internal request with valid shared key -> allowed through, returns 404 for non-existent voucher
    res_internal = client.post(
        f"/api/v1/vouchers/{fake_id}/restore",
        headers={"X-Internal-Key": "aero-internal-secret"}
    )
    assert res_internal.status_code == 404
    data_int = res_internal.json()
    assert data_int["success"] is False
    assert data_int["error"]["code"] == "RESOURCE_NOT_FOUND"


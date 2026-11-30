import json
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import AsyncMock
from uuid import uuid4

import pytest

from app.messaging import consumer


@pytest.mark.asyncio
@pytest.mark.parametrize("event_type,route,payload", [
    ("PaymentFailed", "payment.failed", {"paymentId": str(uuid4()), "bookingId": str(uuid4()),
                                        "code": "PAYMENT_DECLINED", "reason": "Sandbox decline"}),
    ("VoucherRestored", "loyalty.voucher_restored", {"voucherId": str(uuid4()),
                                                  "bookingId": str(uuid4()), "status": "AVAILABLE"}),
    ("VoucherRestored", "loyalty.voucher_restored", {"voucherId": str(uuid4()),
                                                  "bookingId": str(uuid4()), "status": "EXPIRED"}),
    ("VoucherRestoreFailed", "loyalty.voucher_restore_failed", {"voucherId": str(uuid4()),
         "bookingId": str(uuid4()), "code": "VOUCHER_NOT_ELIGIBLE", "reason": "Another booking owns voucher"}),
])
@pytest.mark.parametrize("wrong_route", [False, True])
async def test_compensation_events_do_not_enter_reporting_projections(monkeypatch, event_type, route, payload, wrong_route):
    # Sprint 6 compensation has no reporting projection in the current contract.
    body = {"eventId": str(uuid4()), "eventType": event_type, "eventVersion": 1,
            "occurredAt": datetime.now(timezone.utc).isoformat(),
            "producer": "payment-service" if event_type == "PaymentFailed" else "loyalty-voucher-service",
            "sagaId": str(uuid4()), "correlationId": str(uuid4()), "causationId": str(uuid4()),
            "payload": payload}
    message = SimpleNamespace(body=json.dumps(body).encode(),
                              routing_key="payment.completed" if wrong_route else route,
                              ack=AsyncMock(), reject=AsyncMock())
    ingest = AsyncMock()
    monkeypatch.setattr(consumer, "process_event", ingest)
    # Duplicate delivery must never add revenue or occupancy either.
    for _ in range(2):
        await consumer.process_event_message(message)
    ingest.assert_not_awaited()
    if wrong_route:
        message.ack.assert_not_awaited()
        assert message.reject.await_count == 2
        message.reject.assert_awaited_with(requeue=False)
    else:
        assert message.ack.await_count == 2
        message.reject.assert_not_awaited()


@pytest.mark.asyncio
@pytest.mark.parametrize("event_type,route,wrong_route", [
    ("PaymentRefunded", "payment.refunded", False),
    ("PaymentRefunded", "payment.completed", True),
    ("RefundCompleted", "payment.refunded", False),
    ("RefundCompleted", "refund.completed", False),
    ("RefundCompleted", "payment.completed", True),
])
async def test_refund_events_validate_and_route_to_ingestion(monkeypatch, event_type, route, wrong_route):
    body = {
        "eventId": str(uuid4()),
        "eventType": event_type,
        "eventVersion": 1,
        "occurredAt": datetime.now(timezone.utc).isoformat(),
        "producer": "payment-service",
        "sagaId": str(uuid4()),
        "correlationId": str(uuid4()),
        "causationId": str(uuid4()),
        "payload": {
            "paymentId": str(uuid4()),
            "bookingId": str(uuid4()),
            "refundId": str(uuid4()),
            "amount": "125.50",
            "reason": "BOOKING_CANCELLED",
            "providerRefundId": "RF-123",
            "refundReference": "RF-123",
            "status": "REFUNDED",
        },
    }
    message = SimpleNamespace(body=json.dumps(body).encode(), routing_key=route, ack=AsyncMock(), reject=AsyncMock())
    ingest = AsyncMock()
    monkeypatch.setattr(consumer, "process_event", ingest)

    await consumer.process_event_message(message)

    if wrong_route:
        ingest.assert_not_awaited()
        message.ack.assert_not_awaited()
        message.reject.assert_awaited_once_with(requeue=False)
    else:
        ingest.assert_awaited_once()
        message.ack.assert_awaited_once()
        message.reject.assert_not_awaited()

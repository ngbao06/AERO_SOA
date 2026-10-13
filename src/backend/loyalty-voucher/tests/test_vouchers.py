from unittest.mock import patch
from fastapi.testclient import TestClient
import uuid

def test_get_vouchers_empty(client: TestClient):
    with patch("app.services.voucher_service.VoucherService.get_vouchers_for_user") as mock_get_all:
        mock_get_all.return_value = ([], 0)
        
        response = client.get("/api/v1/vouchers")
        
        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["data"]["items"] == []

def test_create_voucher(client: TestClient):
    with patch("app.services.voucher_service.VoucherService.create_voucher") as mock_create:
        from datetime import datetime
        test_id = str(uuid.uuid4())
        import unittest.mock as mock
        mock_voucher = mock.MagicMock()
        mock_voucher.id = test_id
        mock_voucher.code = "TEST100"
        mock_voucher.discount_type.value = "PERCENT"
        mock_voucher.discount_value = 10.0
        mock_voucher.expires_at = datetime.utcnow()
        mock_voucher.status.value = "AVAILABLE"
        mock_create.return_value = mock_voucher
        
        payload = {
            "code": "TEST100",
            "discountType": "PERCENT",
            "discountValue": 10.0,
            "expiresAt": "2030-12-31T23:59:59Z"
        }
        
        response = client.post("/api/v1/vouchers", json=payload)
        
        assert response.status_code == 201
        data = response.json()
        assert data["success"] is True
        assert data["data"]["code"] == "TEST100"
        assert data["data"]["discountType"] == "PERCENT"

def test_apply_voucher_success(client: TestClient):
    with patch("app.services.voucher_service.VoucherService.apply_voucher") as mock_apply:
        test_voucher_id = str(uuid.uuid4())
        test_booking_id = str(uuid.uuid4())
        mock_apply.return_value = {
            "voucher_id": test_voucher_id,
            "code": "APPLY10",
            "discount_amount": 50000.0,
            "final_amount": 450000.0,
            "status": "USED",
            "booking_id": test_booking_id
        }
        
        payload = {
            "code": "APPLY10",
            "bookingId": test_booking_id,
            "orderAmount": 500000.0
        }
        
        response = client.post("/api/v1/vouchers/apply", json=payload)
        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["data"]["voucherId"] == test_voucher_id
        assert data["data"]["status"] == "USED"

def test_apply_voucher_already_used_rejected(client: TestClient):
    from fastapi import HTTPException
    with patch("app.services.voucher_service.VoucherService.apply_voucher") as mock_apply:
        mock_apply.side_effect = HTTPException(
            status_code=422,
            detail="Voucher is not available. Status: USED"
        )
        
        payload = {
            "code": "APPLY10",
            "bookingId": str(uuid.uuid4()),
            "orderAmount": 500000.0
        }
        
        response = client.post("/api/v1/vouchers/apply", json=payload)
        assert response.status_code == 422
        data = response.json()
        assert data["success"] is False
        assert data["error"]["code"] == "BUSINESS_RULE_VIOLATION"


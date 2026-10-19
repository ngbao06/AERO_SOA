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
            "discount_type": "PERCENT",
            "discount_value": 10.0,
            "discount_amount": None,
            "final_amount": None,
            "status": "USED",
            "booking_id": test_booking_id
        }
        
        payload = {
            "code": "APPLY10",
            "bookingId": test_booking_id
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
            "bookingId": str(uuid.uuid4())
        }
        
        response = client.post("/api/v1/vouchers/apply", json=payload)
        assert response.status_code == 422
        data = response.json()
        assert data["success"] is False
        assert data["error"]["code"] == "BUSINESS_RULE_VIOLATION"

def test_restore_voucher_without_internal_credentials_rejected(client: TestClient):
    fake_id = str(uuid.uuid4())
    # 1. No internal headers -> 403
    res_no_header = client.post(f"/api/v1/vouchers/{fake_id}/restore")
    assert res_no_header.status_code == 403
    data = res_no_header.json()
    assert data["success"] is False
    assert data["error"]["code"] == "FORBIDDEN"

    # 2. X-Internal-Service: true without admin role or secret -> 403
    res_marker_only = client.post(
        f"/api/v1/vouchers/{fake_id}/restore",
        headers={"X-Internal-Service": "true", "X-User-Roles": "PASSENGER"}
    )
    assert res_marker_only.status_code == 403
    assert res_marker_only.json()["error"]["code"] == "FORBIDDEN"

def test_restore_voucher_with_internal_secret_success(client: TestClient):
    fake_id = str(uuid.uuid4())
    with patch("app.services.voucher_service.VoucherService.restore_voucher_internal") as mock_restore:
        import unittest.mock as mock
        mock_voucher = mock.MagicMock()
        mock_voucher.id = uuid.UUID(fake_id)
        mock_voucher.code = "RESTORED1"
        mock_voucher.status.value = "AVAILABLE"
        mock_restore.return_value = mock_voucher

        res = client.post(
            f"/api/v1/vouchers/{fake_id}/restore",
            headers={"X-Internal-Key": "aero-internal-secret"}
        )
        assert res.status_code == 200
        data = res.json()
        assert data["success"] is True
        assert data["data"] is None

def test_restore_voucher_with_admin_and_internal_marker_success(client: TestClient):
    fake_id = str(uuid.uuid4())
    with patch("app.services.voucher_service.VoucherService.restore_voucher_internal") as mock_restore:
        import unittest.mock as mock
        mock_voucher = mock.MagicMock()
        mock_voucher.id = uuid.UUID(fake_id)
        mock_voucher.code = "RESTORED2"
        mock_voucher.status.value = "AVAILABLE"
        mock_restore.return_value = mock_voucher

        res = client.post(
            f"/api/v1/vouchers/{fake_id}/restore",
            headers={
                "X-Internal-Service": "true",
                "X-User-Roles": "ADMIN"
            }
        )
        assert res.status_code == 200
        data = res.json()
        assert data["success"] is True


import pytest
from fastapi.testclient import TestClient
from unittest.mock import patch, AsyncMock
from datetime import datetime, timezone
import uuid

from app.main import app

client = TestClient(app)

ADMIN_USER_ID = "a1b2c3d4-0000-0000-0000-000000000001"
PASSENGER_USER_ID = "a1b2c3d4-0000-0000-0000-000000000002"

ADMIN_HEADERS = {
    "x-user-id": ADMIN_USER_ID,
    "x-user-roles": "ADMIN",
    "x-request-id": str(uuid.uuid4())
}

PASSENGER_HEADERS = {
    "x-user-id": PASSENGER_USER_ID,
    "x-user-roles": "PASSENGER",
    "x-request-id": str(uuid.uuid4())
}

def test_dashboard_preset_today():
    with patch("app.repositories.mongo.report_repository.ReportRepository.get_dashboard_metrics", new_callable=AsyncMock) as mock_metrics:
        mock_metrics.return_value = {
            "totalRevenue": 15000000.0,
            "totalBookings": 12,
            "averageLoadFactor": 85.5,
            "activeFlights": 4
        }
        
        response = client.get("/api/v1/reports/dashboard", params={"preset": "TODAY"}, headers=ADMIN_HEADERS)
        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["data"]["metrics"]["totalRevenue"] == 15000000.0
        assert data["data"]["metrics"]["totalBookings"] == 12

def test_revenue_report():
    with patch("app.repositories.mongo.report_repository.ReportRepository.get_revenue_by_date", new_callable=AsyncMock) as mock_revenue:
        mock_revenue.return_value = [
            {"key": "VN", "revenue": "10000000.00", "bookingCount": 8}
        ]
        
        from_date = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        to_date = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        
        response = client.get(
            "/api/v1/reports/revenue",
            params={"from": from_date, "to": to_date, "groupBy": "airline"},
            headers=ADMIN_HEADERS
        )
        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["data"]["groupBy"] == "airline"
        assert len(data["data"]["items"]) == 1
        assert data["data"]["items"][0]["key"] == "VN"

def test_load_factor_report():
    with patch("app.repositories.mongo.report_repository.ReportRepository.get_load_factor", new_callable=AsyncMock) as mock_lf:
        mock_lf.return_value = (150, 180)
        
        from_date = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        to_date = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        
        response = client.get(
            "/api/v1/reports/load-factor",
            params={"from": from_date, "to": to_date},
            headers=ADMIN_HEADERS
        )
        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["data"]["soldSeats"] == 150
        assert data["data"]["totalSeats"] == 180

def test_snapshots_list():
    with patch("app.repositories.mongo.report_repository.ReportRepository.get_snapshots", new_callable=AsyncMock) as mock_snapshots:
        mock_snapshots.return_value = []
        
        from_date = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        to_date = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        
        response = client.get(
            "/api/v1/reports/snapshots",
            params={"snapshotType": "DAILY", "from": from_date, "to": to_date},
            headers=ADMIN_HEADERS
        )
        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert "items" in data["data"]

def test_rebuild_snapshot_accepted():
    from_date = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    to_date = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    
    payload = {
        "snapshotType": "DAILY",
        "from": from_date,
        "to": to_date
    }
    
    response = client.post("/api/v1/reports/snapshots/rebuild", json=payload, headers=ADMIN_HEADERS)
    assert response.status_code == 202
    data = response.json()
    assert data["success"] is True
    assert data["data"]["status"] == "QUEUED"

def test_passenger_cannot_access_dashboard():
    response = client.get("/api/v1/reports/dashboard", params={"preset": "TODAY"}, headers=PASSENGER_HEADERS)
    assert response.status_code == 403
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "FORBIDDEN"

def test_unauthenticated_cannot_access_dashboard():
    response = client.get("/api/v1/reports/dashboard", params={"preset": "TODAY"})
    assert response.status_code == 401
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "AUTHENTICATION_REQUIRED"

def test_reversed_dashboard_range_rejected():
    response = client.get(
        "/api/v1/reports/dashboard",
        params={"from": "2026-10-15T12:00:00Z", "to": "2026-10-14T12:00:00Z"},
        headers=ADMIN_HEADERS
    )
    assert response.status_code == 400
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "VALIDATION_ERROR"

def test_reversed_revenue_range_rejected():
    response = client.get(
        "/api/v1/reports/revenue",
        params={"from": "2026-10-15T12:00:00Z", "to": "2026-10-14T12:00:00Z", "groupBy": "day"},
        headers=ADMIN_HEADERS
    )
    assert response.status_code == 400
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "VALIDATION_ERROR"

def test_unknown_revenue_group_by_rejected():
    response = client.get(
        "/api/v1/reports/revenue",
        params={"from": "2026-10-01T00:00:00Z", "to": "2026-10-15T00:00:00Z", "groupBy": "month"},
        headers=ADMIN_HEADERS
    )
    assert response.status_code == 400
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "VALIDATION_ERROR"

def test_malformed_flight_id_rejected():
    response = client.get(
        "/api/v1/reports/load-factor",
        params={"from": "2026-10-01T00:00:00Z", "to": "2026-10-15T00:00:00Z", "flightId": "not-a-uuid"},
        headers=ADMIN_HEADERS
    )
    assert response.status_code == 400
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "VALIDATION_ERROR"

def test_unknown_snapshot_type_rejected():
    response = client.get(
        "/api/v1/reports/snapshots",
        params={"snapshotType": "RAW", "from": "2026-10-01T00:00:00Z", "to": "2026-10-15T00:00:00Z"},
        headers=ADMIN_HEADERS
    )
    assert response.status_code == 400
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "VALIDATION_ERROR"

def test_reversed_snapshot_range_rejected():
    response = client.get(
        "/api/v1/reports/snapshots",
        params={"snapshotType": "DAILY", "from": "2026-10-15T00:00:00Z", "to": "2026-10-01T00:00:00Z"},
        headers=ADMIN_HEADERS
    )
    assert response.status_code == 400
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "VALIDATION_ERROR"

def test_rebuild_with_server_managed_fields_rejected():
    payload = {
        "snapshotType": "DAILY",
        "from": "2026-10-01T00:00:00Z",
        "to": "2026-10-15T00:00:00Z",
        "jobId": "ffffffff-ffff-4fff-8fff-ffffffffffff",
        "status": "COMPLETED"
    }
    response = client.post("/api/v1/reports/snapshots/rebuild", json=payload, headers=ADMIN_HEADERS)
    assert response.status_code == 400
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "VALIDATION_ERROR"

def test_rebuild_with_reversed_dates_rejected():
    payload = {
        "snapshotType": "DAILY",
        "from": "2026-10-15T00:00:00Z",
        "to": "2026-10-01T00:00:00Z"
    }
    response = client.post("/api/v1/reports/snapshots/rebuild", json=payload, headers=ADMIN_HEADERS)
    assert response.status_code == 400
    data = response.json()
    assert data["success"] is False
    assert data["error"]["code"] == "VALIDATION_ERROR"


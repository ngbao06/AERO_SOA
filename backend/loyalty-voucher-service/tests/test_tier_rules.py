from unittest.mock import patch
from fastapi.testclient import TestClient

def test_get_tier_rules_empty(client: TestClient):
    with patch("app.services.tier_rule_service.TierRuleService.get_active_rules") as mock_get_all:
        mock_get_all.return_value = []
        
        response = client.get("/api/v1/tier-rules")
        
        assert response.status_code == 200
        data = response.json()
        assert data["success"] is True
        assert data["data"] == {"items": []}

def test_create_tier_rule(client: TestClient):
    with patch("app.services.tier_rule_service.TierRuleService.create_rule") as mock_create:
        import uuid
        from datetime import datetime
        mock_create.return_value = {
            "id": str(uuid.uuid4()),
            "tier": "SILVER",
            "minimum_points": 1000,
            "minimum_flight_miles": 0,
            "status": "ACTIVE",
            "created_at": datetime.utcnow().isoformat(),
            "updated_at": datetime.utcnow().isoformat()
        }
        
        payload = {
            "tier": "SILVER",
            "minimumPoints": 1000,
            "minimumFlightMiles": 0
        }
        
        response = client.post("/api/v1/tier-rules", json=payload)
        
        assert response.status_code == 201
        data = response.json()
        assert data["success"] is True
        assert data["data"]["tier"] == "SILVER"
        assert data["data"]["minimumPoints"] == 1000

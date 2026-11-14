import pytest
from unittest.mock import AsyncMock, MagicMock
from fastapi.testclient import TestClient

from app.main import app
from app.core.database import get_db_session, get_mongo_db
from app.core.config import settings
from app.middlewares.auth_middleware import AuthMiddleware
from pydantic import SecretStr
from secrets import token_urlsafe
from uuid import UUID


@pytest.fixture
def internal_secret(monkeypatch):
    value = token_urlsafe(32)
    monkeypatch.setattr(settings, "INTERNAL_SERVICE_SECRET", SecretStr(value))
    return value

# Mock Database Dependencies
@pytest.fixture
def mock_postgres_db():
    mock_db = AsyncMock()
    return mock_db

@pytest.fixture
def mock_mongo_db():
    mock_db = MagicMock()
    return mock_db

from app.core.dependencies import get_current_user, AuthUser

@pytest.fixture
def mock_auth_user():
    return AuthUser(user_id="123e4567-e89b-12d3-a456-426614174000", roles=["admin"])

# Override the dependencies in FastAPI app
@pytest.fixture
def test_app(mock_postgres_db, mock_mongo_db, mock_auth_user, internal_secret, monkeypatch):
    async def verified_identity(self, authorization, request_id):
        from fastapi import HTTPException
        identities = {"Bearer test-admin": ["ADMIN"], "Bearer test-passenger": ["PASSENGER"]}
        if authorization not in identities:
            raise HTTPException(401, "Invalid test token")
        return AuthUser(UUID("123e4567-e89b-12d3-a456-426614174000"), identities[authorization])

    monkeypatch.setattr(AuthMiddleware, "verify_bearer", verified_identity)
    app.dependency_overrides[get_db_session] = lambda: mock_postgres_db
    app.dependency_overrides[get_mongo_db] = lambda: mock_mongo_db
    app.dependency_overrides[get_current_user] = lambda: mock_auth_user
    yield app
    app.dependency_overrides.clear()

@pytest.fixture
def client(test_app):
    return TestClient(
        test_app,
        headers={
            "Authorization": "Bearer test-admin",
            "X-User-Id": "123e4567-e89b-12d3-a456-426614174000",
            "X-User-Roles": "ADMIN"
        }
    )

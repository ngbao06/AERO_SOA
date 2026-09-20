import pytest
from unittest.mock import AsyncMock, MagicMock
from fastapi.testclient import TestClient

from app.main import app
from app.core.database import get_db_session, get_mongo_db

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
def test_app(mock_postgres_db, mock_mongo_db, mock_auth_user):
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
            "X-User-Id": "123e4567-e89b-12d3-a456-426614174000",
            "X-User-Roles": "ADMIN"
        }
    )

from fastapi.testclient import TestClient
from app.core.config import settings


def test_health_check_endpoint(client: TestClient):
    """
    Verify GET /api/v1/health returns expected status and service name.
    """
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["service"] == settings.APP_NAME
    assert data["version"] == settings.VERSION
    assert data["environment"] == settings.APP_ENV


def test_api_version_prefix_enforcement(client: TestClient):
    """
    Verify that API endpoints are properly prefixed with /api/v1.
    """
    # Without /api/v1 prefix, endpoint should return 404
    direct_response = client.get("/health")
    assert direct_response.status_code == 404

    # With /api/v1 prefix, endpoint should succeed
    v1_response = client.get("/api/v1/health")
    assert v1_response.status_code == 200


def test_database_health_check(client: TestClient):
    """
    Verify GET /api/v1/health/db executes ping query and returns connected state.
    """
    response = client.get("/api/v1/health/db")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["database"] == "connected"
    assert "dialect" in data

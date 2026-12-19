from fastapi.testclient import TestClient
from app.core.config import settings


def test_app_imports_and_root(client: TestClient):
    """Verify application root endpoint works."""
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["name"] == settings.APP_NAME
    assert data["status"] == "online"
    assert data["docs_url"] == "/docs"
    assert data["health_check"] == "/api/v1/health"


def test_invalid_api_route_returns_404(client: TestClient):
    """Verify that undefined endpoints return consistent 404 response."""
    response = client.get("/api/v1/non-existent-endpoint-route-xyz")
    assert response.status_code == 404
    data = response.json()
    assert data["success"] is False
    assert data["statusCode"] == 404


def test_openapi_documentation_endpoints(client: TestClient):
    """Verify /docs, /redoc, and /openapi.json are accessible."""
    docs_resp = client.get("/docs")
    assert docs_resp.status_code == 200

    redoc_resp = client.get("/redoc")
    assert redoc_resp.status_code == 200

    openapi_resp = client.get("/openapi.json")
    assert openapi_resp.status_code == 200
    openapi_data = openapi_resp.json()
    assert openapi_data["info"]["title"] == settings.APP_NAME
    assert "/api/v1/health" in openapi_data["paths"]


def test_cors_headers_present(client: TestClient):
    """Verify CORS preflight or response headers allow configured origins."""
    origin = "http://localhost:5173"
    response = client.options(
        "/api/v1/health",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "GET",
        },
    )
    # FastApi CORSMiddleware responds to OPTIONS preflight
    assert response.status_code in [200, 204]
    assert response.headers.get("access-control-allow-origin") in [origin, "*"]

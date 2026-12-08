"""Tests for health endpoint, CORS policy, security headers, and error envelopes."""

import asyncio

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import Settings
from app.main import create_app
from app.repositories import postgres_repo
from app.services.ocr import MAX_UPLOAD_BYTES


@pytest.fixture
def client() -> TestClient:
    test_settings = Settings(
        app_name="labellens-api",
        app_env="test",
        app_version="0.1.0",
        allowed_origins="http://localhost:5173",
    )
    return TestClient(create_app(settings_override=test_settings))


def test_health_endpoint_returns_expected_contract(client: TestClient) -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "service": "labellens-api",
        "version": "0.1.0",
        "environment": "test",
        "knowledge_base_version": "0.5.3",
        "reviewed_ingredient_count": 53,
    }


def test_security_headers_are_attached(client: TestClient) -> None:
    response = client.get("/health")
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert response.headers["referrer-policy"] == "strict-origin-when-cross-origin"
    assert "geolocation=()" in response.headers["permissions-policy"]
    assert "camera=(self)" in response.headers["permissions-policy"]
    assert response.headers["cache-control"] == "no-store"


def test_cors_allows_configured_origin_and_blocks_unknown_origin(client: TestClient) -> None:
    allowed = client.options(
        "/health",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert allowed.status_code == 200
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:5173"
    assert allowed.headers["x-content-type-options"] == "nosniff"

    disallowed = client.options(
        "/health",
        headers={
            "Origin": "https://untrusted.example.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert "access-control-allow-origin" not in disallowed.headers


def test_unknown_route_returns_standard_error_envelope(client: TestClient) -> None:
    response = client.get("/api/nonexistent-route")
    assert response.status_code == 404
    body = response.json()
    assert body == {
        "error": {
            "code": "NOT_FOUND",
            "message": "Not Found",
            "details": [],
        }
    }


def test_unhandled_error_never_leaks_stack_trace() -> None:
    test_settings = Settings(app_env="test")
    test_app = create_app(settings_override=test_settings)

    @test_app.get("/boom")
    def raise_boom() -> dict[str, str]:
        raise RuntimeError("sensitive internal path C:/secret/db.sqlite")

    local_client = TestClient(test_app, raise_server_exceptions=False)
    response = local_client.get("/boom")
    assert response.status_code == 500
    body = response.json()
    assert body["error"]["code"] == "INTERNAL_SERVER_ERROR"
    assert "sensitive internal path" not in str(body)
    assert "Traceback" not in response.text
    assert response.headers["cache-control"] == "no-store"


def test_oversized_json_returns_structured_413_with_cors(client: TestClient) -> None:
    response = client.post(
        "/api/analyze",
        headers={"Content-Type": "application/json", "Origin": "http://localhost:5173"},
        content=b'{"ingredients_text":"Water"}' + b" " * (1024 * 1024),
    )
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "PAYLOAD_TOO_LARGE"
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert response.headers["x-content-type-options"] == "nosniff"
    assert client.post("/api/analyze", json={"ingredients_text": "Water"}).status_code == 200


def test_oversized_multipart_is_rejected_before_form_validation(client: TestClient) -> None:
    response = client.post(
        "/api/ocr/extract",
        files={"unused": ("oversized.jpg", b"a" * (MAX_UPLOAD_BYTES + 65537), "image/jpeg")},
    )
    assert response.status_code == 413
    assert response.json()["error"]["code"] == "PAYLOAD_TOO_LARGE"


def test_streamed_body_without_content_length_is_bounded(client: TestClient) -> None:
    async def stream():
        yield b'{"ingredients_text":"Water"}'
        for _ in range(17):
            yield b" " * 65536

    async def post_stream():
        async with httpx.AsyncClient(
            transport=httpx.ASGITransport(app=client.app),
            base_url="http://test",
        ) as session:
            return await session.post(
                "/api/explain", content=stream(), headers={"Content-Type": "application/json"},
            )

    assert asyncio.run(post_stream()).status_code == 413


def test_database_outage_uses_same_error_for_analysis_and_ocr(monkeypatch) -> None:
    psycopg = pytest.importorskip("psycopg")

    def unavailable(_url):
        raise psycopg.OperationalError("Database connection details are internal.")

    monkeypatch.setattr(postgres_repo, "connect_database", unavailable)
    client = TestClient(create_app(Settings(
        app_env="test", repository_backend="postgres", database_url="postgresql://fixtures/db",
    )), raise_server_exceptions=False)
    responses = [
        client.get("/health"),
        client.post("/api/analyze", json={"ingredients_text": "Water"}),
        client.post("/api/ocr/extract", files={"file": ("label.png", b"fixture", "image/png")}),
    ]
    for response in responses:
        assert response.status_code == 503
        assert response.json()["error"]["message"] == (
            "The evidence library is temporarily unavailable."
        )


def test_production_api_has_a_content_security_policy() -> None:
    client = TestClient(create_app(Settings(app_env="production")))
    response = client.get("/health")
    assert "default-src 'none'" in response.headers["content-security-policy"]


def test_wildcard_cors_origin_is_rejected() -> None:
    with pytest.raises(ValidationError):
        Settings(allowed_origins="*")

import pytest
from fastapi.testclient import TestClient

from app.auth import SESSION_COOKIE, _sessions
from app.main import app


@pytest.fixture
def client():
    _sessions.clear()
    with TestClient(app) as test_client:
        yield test_client
    _sessions.clear()


def test_auth_status_requires_a_valid_session(client: TestClient) -> None:
    assert client.get("/api/auth/me").status_code == 401

    client.cookies.set(SESSION_COOKIE, "unknown-session")
    assert client.get("/api/auth/me").status_code == 401


def test_login_rejects_invalid_credentials(client: TestClient) -> None:
    response = client.post(
        "/api/auth/login", json={"username": "user", "password": "wrong"}
    )

    assert response.status_code == 401
    assert SESSION_COOKIE not in client.cookies


def test_login_sets_http_only_session_and_authenticates_user(
    client: TestClient,
) -> None:
    response = client.post(
        "/api/auth/login", json={"username": "user", "password": "password"}
    )

    assert response.status_code == 200
    assert response.json() == {"id": "user", "username": "user"}
    assert "httponly" in response.headers["set-cookie"].lower()
    assert "samesite=lax" in response.headers["set-cookie"].lower()
    assert client.get("/api/auth/me").json() == {"id": "user", "username": "user"}


def test_logout_invalidates_session_and_clears_cookie(client: TestClient) -> None:
    client.post("/api/auth/login", json={"username": "user", "password": "password"})

    response = client.post("/api/auth/logout")

    assert response.status_code == 204
    assert "max-age=0" in response.headers["set-cookie"].lower()
    assert client.get("/api/auth/me").status_code == 401

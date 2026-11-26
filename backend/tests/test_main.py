import re
from pathlib import Path

from fastapi.testclient import TestClient

from app.main import app, resolve_static_dir


client = TestClient(app)


def test_root_serves_auth_gated_frontend() -> None:
    response = client.get("/")

    assert response.status_code == 200
    assert "Kanban Studio" in response.text
    assert "Checking sign-in" in response.text
    assert "Align roadmap themes" not in response.text


def test_hello_api_returns_message() -> None:
    response = client.get("/api/hello")

    assert response.status_code == 200
    assert response.json() == {"message": "Hello from the Project Management API"}


def test_root_assets_are_served() -> None:
    page = client.get("/")
    asset_path = next(
        path
        for path in re.findall(r'(?:src|href)="([^"]+)"', page.text)
        if path.startswith("/_next/static/")
    )

    response = client.get(asset_path)

    assert response.status_code == 200
    assert response.content


def test_resolve_static_dir_uses_configured_directory(
    monkeypatch, tmp_path: Path
) -> None:
    monkeypatch.setenv("STATIC_DIR", str(tmp_path))

    assert resolve_static_dir() == tmp_path


def test_resolve_static_dir_falls_back_to_backend_static(monkeypatch) -> None:
    monkeypatch.setenv("STATIC_DIR", "/path/that/does/not/exist")

    assert resolve_static_dir().name == "static"

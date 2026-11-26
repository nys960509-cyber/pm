import re

from fastapi.testclient import TestClient


def test_root_serves_auth_gated_frontend(client: TestClient) -> None:
    response = client.get("/")

    assert response.status_code == 200
    assert "Kanban Studio" in response.text
    assert "Checking sign-in" in response.text
    assert "Align roadmap themes" not in response.text


def test_root_assets_are_served(client: TestClient) -> None:
    page = client.get("/")
    asset_path = next(
        path
        for path in re.findall(r'(?:src|href)="([^"]+)"', page.text)
        if path.startswith("/_next/static/")
    )

    response = client.get(asset_path)

    assert response.status_code == 200
    assert response.content


def test_hello_api_returns_message(client: TestClient) -> None:
    response = client.get("/api/hello")

    assert response.status_code == 200
    assert response.json() == {"message": "Hello from the Project Management API"}

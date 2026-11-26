from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from app.auth import _sessions
from app.assistant import _histories
from app.main import app


@pytest.fixture
def client(tmp_path, monkeypatch) -> Iterator[TestClient]:
    monkeypatch.setenv("DATABASE_PATH", str(tmp_path / "pm.sqlite3"))
    _sessions.clear()
    _histories.clear()
    with TestClient(app) as test_client:
        yield test_client
    _sessions.clear()
    _histories.clear()

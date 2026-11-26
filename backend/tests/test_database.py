import sqlite3

import pytest
from fastapi.testclient import TestClient

from app.database import db_connection, database_path


def test_startup_creates_database_schema_and_mvp_user(
    client: TestClient, tmp_path
) -> None:
    path = database_path()
    assert path == tmp_path / "pm.sqlite3"
    assert path.exists()

    with db_connection() as connection:
        tables = {
            row["name"]
            for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type = 'table'"
            )
        }
        user = connection.execute(
            "SELECT id, username FROM users WHERE id = 'user'"
        ).fetchone()

    assert {"users", "boards", "board_columns", "cards"} <= tables
    assert dict(user) == {"id": "user", "username": "user"}


def test_database_connections_enable_and_enforce_foreign_keys(client: TestClient) -> None:
    with db_connection() as connection:
        assert connection.execute("PRAGMA foreign_keys").fetchone()[0] == 1
        with pytest.raises(sqlite3.IntegrityError):
            connection.execute(
                "INSERT INTO boards (id, user_id) VALUES ('orphan-board', 'missing-user')"
            )

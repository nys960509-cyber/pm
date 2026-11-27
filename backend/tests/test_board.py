import sqlite3

import pytest
from fastapi.testclient import TestClient

from app.auth import SESSION_COOKIE, _sessions
from app.database import database_path


def sign_in(client: TestClient) -> None:
    response = client.post(
        "/api/auth/login", json={"username": "user", "password": "password"}
    )
    assert response.status_code == 200


def test_board_is_authenticated_and_first_read_seeds_one_starter_board(
    client: TestClient,
) -> None:
    assert client.get("/api/board").status_code == 401
    sign_in(client)

    response = client.get("/api/board")
    assert response.status_code == 200
    board = response.json()
    assert [(column["id"], column["title"]) for column in board["columns"]] == [
        ("col-backlog", "Backlog"),
        ("col-discovery", "Discovery"),
        ("col-progress", "In Progress"),
        ("col-review", "Review"),
        ("col-done", "Done"),
    ]
    assert len(board["cards"]) == 8
    assert board["columns"][0]["cardIds"] == ["card-1", "card-2"]
    assert client.get("/api/board").json() == board

    with sqlite3.connect(database_path()) as connection:
        assert connection.execute("SELECT COUNT(*) FROM boards").fetchone()[0] == 1
        assert connection.execute("SELECT COUNT(*) FROM cards").fetchone()[0] == 8


def test_column_rename_validates_id_and_title(client: TestClient) -> None:
    sign_in(client)

    response = client.put(
        "/api/board/columns/col-backlog", json={"title": "  Ready  "}
    )
    assert response.status_code == 200
    assert response.json()["columns"][0]["title"] == "Ready"
    assert client.put(
        "/api/board/columns/not-a-column", json={"title": "Other"}
    ).status_code == 404
    assert client.put(
        "/api/board/columns/col-backlog", json={"title": "   "}
    ).status_code == 422
    assert len(client.get("/api/board").json()["columns"]) == 5


def test_card_create_edit_delete_and_compact_positions(client: TestClient) -> None:
    sign_in(client)
    create = client.post(
        "/api/board/columns/col-backlog/cards",
        json={"title": "  New task  ", "details": "Notes"},
    )
    assert create.status_code == 200
    board = create.json()
    new_id = board["columns"][0]["cardIds"][-1]
    assert board["cards"][new_id] == {"id": new_id, "title": "New task", "details": "Notes"}

    edit = client.put(
        f"/api/board/cards/{new_id}", json={"title": "Updated task", "details": "Revised notes"}
    )
    assert edit.status_code == 200
    assert edit.json()["cards"][new_id]["title"] == "Updated task"
    assert edit.json()["cards"][new_id]["details"] == "Revised notes"

    assert client.put(
        f"/api/board/cards/{new_id}", json={"title": "   ", "details": ""}
    ).status_code == 422
    assert client.delete("/api/board/cards/not-a-card").status_code == 404
    deleted = client.delete("/api/board/cards/card-1")
    assert deleted.status_code == 200
    assert "card-1" not in deleted.json()["cards"]
    assert deleted.json()["columns"][0]["cardIds"] == ["card-2", new_id]

    with sqlite3.connect(database_path()) as connection:
        positions = connection.execute(
            "SELECT id, position FROM cards WHERE column_id = 'col-backlog' ORDER BY position"
        ).fetchall()
    assert positions == [("card-2", 0), (new_id, 1)]


def test_card_reorder_and_move_keep_contiguous_positions(client: TestClient) -> None:
    sign_in(client)

    same_column = client.put(
        "/api/board/cards/card-2/position",
        json={"column_id": "col-backlog", "position": 0},
    )
    assert same_column.json()["columns"][0]["cardIds"] == ["card-2", "card-1"]

    moved = client.put(
        "/api/board/cards/card-2/position",
        json={"column_id": "col-review", "position": 0},
    )
    columns = {column["id"]: column["cardIds"] for column in moved.json()["columns"]}
    assert columns["col-backlog"] == ["card-1"]
    assert columns["col-review"] == ["card-2", "card-6"]

    invalid_position = client.put(
        "/api/board/cards/card-2/position",
        json={"column_id": "col-backlog", "position": 99},
    )
    assert invalid_position.status_code == 422
    assert client.put(
        "/api/board/cards/card-2/position",
        json={"column_id": "missing-column", "position": 0},
    ).status_code == 404
    assert client.put(
        "/api/board/cards/missing-card/position",
        json={"column_id": "col-backlog", "position": 0},
    ).status_code == 404


def test_board_data_is_persistent_across_app_restart(client: TestClient, tmp_path, monkeypatch) -> None:
    path = tmp_path / "pm.sqlite3"
    monkeypatch.setenv("DATABASE_PATH", str(path))
    sign_in(client)
    client.get("/api/board")
    created = client.post(
        "/api/board/columns/col-backlog/cards",
        json={"title": "Persist me", "details": "Across restart"},
    )
    assert created.status_code == 200
    created_id = created.json()["columns"][0]["cardIds"][-1]

    _sessions.clear()
    with TestClient(client.app) as restarted_client:
        sign_in(restarted_client)
        board = restarted_client.get("/api/board").json()

    assert board["cards"][created_id] == {
        "id": created_id,
        "title": "Persist me",
        "details": "Across restart",
    }
    with sqlite3.connect(path) as connection:
        assert connection.execute("SELECT COUNT(*) FROM boards").fetchone()[0] == 1


def test_users_cannot_read_or_change_each_others_boards(client: TestClient) -> None:
    sign_in(client)
    user_one_token = client.cookies.get(SESSION_COOKIE)
    client.get("/api/board")
    with sqlite3.connect(database_path()) as connection:
        connection.execute(
            "INSERT INTO users (id, username) VALUES ('user-2', 'alex')"
        )
        first_board_id = connection.execute(
            "SELECT id FROM boards WHERE user_id = 'user'"
        ).fetchone()[0]

    second_token = "session-for-user-2"
    _sessions[second_token] = "user-2"
    with TestClient(client.app) as second_client:
        second_client.cookies.set(SESSION_COOKIE, second_token)
        user_two = second_client.get("/api/board").json()
        assert len(user_two["cards"]) == 8
        with sqlite3.connect(database_path()) as connection:
            first_board_id = connection.execute(
                "SELECT id FROM boards WHERE user_id = 'user'"
            ).fetchone()[0]
            owner_two_board_id = connection.execute(
                "SELECT id FROM boards WHERE user_id = 'user-2'"
            ).fetchone()[0]
        assert owner_two_board_id != first_board_id

        owner_one_write = client.post(
            "/api/board/columns/col-backlog/cards",
            json={"title": "User one private", "details": "Only user one"},
        )
        assert owner_one_write.status_code == 200
        user_two_after = second_client.get("/api/board").json()
        assert all(
            card["title"] != "User one private"
            for card in user_two_after["cards"].values()
        )
        owner_two_write = second_client.post(
            "/api/board/columns/col-backlog/cards",
            json={"title": "User two private", "details": "Only user two"},
        )
        assert owner_two_write.status_code == 200

    client.cookies.set(SESSION_COOKIE, user_one_token)
    user_one_after = client.get("/api/board").json()
    assert any(card["title"] == "User one private" for card in user_one_after["cards"].values())
    assert all(card["title"] != "User two private" for card in user_one_after["cards"].values())


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("PUT", "/api/board/columns/col-backlog", {"title": "C" * 61}),
        ("POST", "/api/board/columns/col-backlog/cards", {"title": "T" * 201}),
        ("POST", "/api/board/columns/col-backlog/cards", {"title": "Task", "details": "D" * 5001}),
        ("PUT", "/api/board/cards/card-1", {"title": "T" * 201, "details": ""}),
        ("PUT", "/api/board/cards/card-1", {"title": "Task", "details": "D" * 5001}),
    ],
)
def test_rejects_oversized_text(client: TestClient, method: str, path: str, body: dict) -> None:
    sign_in(client)
    before = client.get("/api/board").json()

    assert client.request(method, path, json=body).status_code == 422
    assert client.get("/api/board").json() == before


def test_accepts_text_at_the_size_limits(client: TestClient) -> None:
    sign_in(client)

    assert client.put("/api/board/columns/col-backlog", json={"title": "C" * 60}).status_code == 200
    created = client.post(
        "/api/board/columns/col-backlog/cards", json={"title": "T" * 200, "details": "D" * 5000}
    )
    assert created.status_code == 200

from uuid import uuid4

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator

from app.auth import User, get_current_user
from app.database import db_connection

router = APIRouter(prefix="/api/board", tags=["board"])

FIXED_COLUMNS = [
    ("col-backlog", "Backlog"),
    ("col-discovery", "Discovery"),
    ("col-progress", "In Progress"),
    ("col-review", "Review"),
    ("col-done", "Done"),
]

STARTER_CARDS = [
    ("card-1", "col-backlog", 0, "Align roadmap themes", "Draft quarterly themes with impact statements and metrics."),
    ("card-2", "col-backlog", 1, "Gather customer signals", "Review support tags, sales notes, and churn feedback."),
    ("card-3", "col-discovery", 0, "Prototype analytics view", "Sketch initial dashboard layout and key drill-downs."),
    ("card-4", "col-progress", 0, "Refine status language", "Standardize column labels and tone across the board."),
    ("card-5", "col-progress", 1, "Design card layout", "Add hierarchy and spacing for scanning dense lists."),
    ("card-6", "col-review", 0, "QA micro-interactions", "Verify hover, focus, and loading states."),
    ("card-7", "col-done", 0, "Ship marketing page", "Final copy approved and asset pack delivered."),
    ("card-8", "col-done", 1, "Close onboarding sprint", "Document release notes and share internally."),
]


class ColumnRename(BaseModel):
    title: str

    @field_validator("title")
    @classmethod
    def title_must_not_be_blank(cls, value: str) -> str:
        title = value.strip()
        if not title:
            raise ValueError("Column title cannot be blank")
        return title


class CardCreate(BaseModel):
    title: str
    details: str = ""

    @field_validator("title")
    @classmethod
    def title_must_not_be_blank(cls, value: str) -> str:
        title = value.strip()
        if not title:
            raise ValueError("Card title cannot be blank")
        return title


class CardEdit(BaseModel):
    title: str
    details: str

    @field_validator("title")
    @classmethod
    def title_must_not_be_blank(cls, value: str) -> str:
        title = value.strip()
        if not title:
            raise ValueError("Card title cannot be blank")
        return title


class CardMove(BaseModel):
    column_id: str
    position: int = Field(ge=0)


def _not_found(message: str) -> HTTPException:
    return HTTPException(status_code=404, detail=message)


def _ensure_board(connection, user_id: str) -> str:
    board = connection.execute(
        "SELECT id FROM boards WHERE user_id = ?", (user_id,)
    ).fetchone()
    if board:
        return board["id"]

    if not connection.in_transaction:
        connection.execute("BEGIN IMMEDIATE")
        board = connection.execute(
            "SELECT id FROM boards WHERE user_id = ?", (user_id,)
        ).fetchone()
        if board:
            return board["id"]

    if not connection.execute("SELECT 1 FROM users WHERE id = ?", (user_id,)).fetchone():
        raise _not_found("User not found")

    board_id = uuid4().hex
    connection.execute("INSERT INTO boards (id, user_id) VALUES (?, ?)", (board_id, user_id))
    connection.executemany(
        "INSERT INTO board_columns (board_id, id, title, position) VALUES (?, ?, ?, ?)",
        [(board_id, column_id, title, position) for position, (column_id, title) in enumerate(FIXED_COLUMNS)],
    )
    connection.executemany(
        """INSERT INTO cards (board_id, id, column_id, position, title, details)
           VALUES (?, ?, ?, ?, ?, ?)""",
        [(board_id, card_id, column_id, position, title, details)
         for card_id, column_id, position, title, details in STARTER_CARDS],
    )
    return board_id


def _load_board(connection, board_id: str) -> dict:
    columns = connection.execute(
        "SELECT id, title FROM board_columns WHERE board_id = ? ORDER BY position",
        (board_id,),
    ).fetchall()
    card_rows = connection.execute(
        "SELECT id, column_id, title, details FROM cards WHERE board_id = ? ORDER BY column_id, position",
        (board_id,),
    ).fetchall()
    cards = {
        row["id"]: {"id": row["id"], "title": row["title"], "details": row["details"]}
        for row in card_rows
    }
    card_ids_by_column = {row["id"]: [] for row in columns}
    for row in card_rows:
        card_ids_by_column[row["column_id"]].append(row["id"])
    return {
        "columns": [
            {"id": row["id"], "title": row["title"], "cardIds": card_ids_by_column[row["id"]]}
            for row in columns
        ],
        "cards": cards,
    }


def _touch_board(connection, board_id: str) -> None:
    connection.execute(
        "UPDATE boards SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?",
        (board_id,),
    )


def _set_card_order(connection, board_id: str, column_id: str, card_ids: list[str]) -> None:
    if not card_ids:
        return
    maximum = connection.execute(
        "SELECT COALESCE(MAX(position), -1) FROM cards WHERE board_id = ? AND column_id = ?",
        (board_id, column_id),
    ).fetchone()[0]
    offset = maximum + len(card_ids) + 1
    connection.execute(
        "UPDATE cards SET position = position + ? WHERE board_id = ? AND column_id = ?",
        (offset, board_id, column_id),
    )
    for position, card_id in enumerate(card_ids):
        connection.execute(
            """UPDATE cards
               SET position = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
               WHERE board_id = ? AND id = ?""",
            (position, board_id, card_id),
        )


def _column_card_ids(connection, board_id: str, column_id: str) -> list[str]:
    return [
        row["id"]
        for row in connection.execute(
            "SELECT id FROM cards WHERE board_id = ? AND column_id = ? ORDER BY position",
            (board_id, column_id),
        ).fetchall()
    ]


def _validate_column(connection, board_id: str, column_id: str) -> None:
    if not connection.execute(
        "SELECT 1 FROM board_columns WHERE board_id = ? AND id = ?",
        (board_id, column_id),
    ).fetchone():
        raise _not_found("Column not found")


def _begin_mutation(connection, user_id: str) -> str:
    connection.execute("BEGIN IMMEDIATE")
    return _ensure_board(connection, user_id)


@router.get("")
def get_board(user: User = Depends(get_current_user)) -> dict:
    with db_connection() as connection:
        board_id = _ensure_board(connection, user.id)
        return _load_board(connection, board_id)


@router.put("/columns/{column_id}")
def rename_column(
    column_id: str,
    update: ColumnRename,
    user: User = Depends(get_current_user),
) -> dict:
    with db_connection() as connection:
        board_id = _begin_mutation(connection, user.id)
        _validate_column(connection, board_id, column_id)
        connection.execute(
            "UPDATE board_columns SET title = ? WHERE board_id = ? AND id = ?",
            (update.title, board_id, column_id),
        )
        _touch_board(connection, board_id)
        return _load_board(connection, board_id)


@router.post("/columns/{column_id}/cards")
def create_card(
    column_id: str,
    card: CardCreate,
    user: User = Depends(get_current_user),
) -> dict:
    with db_connection() as connection:
        board_id = _begin_mutation(connection, user.id)
        _validate_column(connection, board_id, column_id)
        position = connection.execute(
            "SELECT COUNT(*) FROM cards WHERE board_id = ? AND column_id = ?",
            (board_id, column_id),
        ).fetchone()[0]
        card_id = f"card-{uuid4().hex}"
        connection.execute(
            """INSERT INTO cards (board_id, id, column_id, position, title, details)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (board_id, card_id, column_id, position, card.title, card.details),
        )
        _touch_board(connection, board_id)
        return _load_board(connection, board_id)


@router.put("/cards/{card_id}")
def edit_card(
    card_id: str,
    update: CardEdit,
    user: User = Depends(get_current_user),
) -> dict:
    with db_connection() as connection:
        board_id = _begin_mutation(connection, user.id)
        result = connection.execute(
            """UPDATE cards
               SET title = ?, details = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
               WHERE board_id = ? AND id = ?""",
            (update.title, update.details, board_id, card_id),
        )
        if result.rowcount == 0:
            raise _not_found("Card not found")
        _touch_board(connection, board_id)
        return _load_board(connection, board_id)


@router.delete("/cards/{card_id}")
def delete_card(card_id: str, user: User = Depends(get_current_user)) -> dict:
    with db_connection() as connection:
        board_id = _begin_mutation(connection, user.id)
        card = connection.execute(
            "SELECT column_id FROM cards WHERE board_id = ? AND id = ?",
            (board_id, card_id),
        ).fetchone()
        if card is None:
            raise _not_found("Card not found")
        connection.execute(
            "DELETE FROM cards WHERE board_id = ? AND id = ?", (board_id, card_id)
        )
        card_ids = _column_card_ids(connection, board_id, card["column_id"])
        _set_card_order(connection, board_id, card["column_id"], card_ids)
        _touch_board(connection, board_id)
        return _load_board(connection, board_id)


@router.put("/cards/{card_id}/position")
def move_card(
    card_id: str,
    move: CardMove,
    user: User = Depends(get_current_user),
) -> dict:
    with db_connection() as connection:
        board_id = _begin_mutation(connection, user.id)
        card = connection.execute(
            "SELECT column_id FROM cards WHERE board_id = ? AND id = ?",
            (board_id, card_id),
        ).fetchone()
        if card is None:
            raise _not_found("Card not found")
        _validate_column(connection, board_id, move.column_id)

        source_column = card["column_id"]
        source_ids = _column_card_ids(connection, board_id, source_column)
        source_ids.remove(card_id)
        if source_column == move.column_id:
            if move.position > len(source_ids):
                raise HTTPException(status_code=422, detail="Position is out of range")
            source_ids.insert(move.position, card_id)
            _set_card_order(connection, board_id, source_column, source_ids)
        else:
            target_ids = _column_card_ids(connection, board_id, move.column_id)
            if move.position > len(target_ids):
                raise HTTPException(status_code=422, detail="Position is out of range")
            connection.execute(
                "UPDATE cards SET column_id = ?, position = ? WHERE board_id = ? AND id = ?",
                (move.column_id, len(target_ids), board_id, card_id),
            )
            target_ids.insert(move.position, card_id)
            _set_card_order(connection, board_id, source_column, source_ids)
            _set_card_order(connection, board_id, move.column_id, target_ids)
        _touch_board(connection, board_id)
        return _load_board(connection, board_id)

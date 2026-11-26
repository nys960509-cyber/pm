"""Authenticated, session-scoped AI board assistant API."""

import json
from typing import Annotated, Literal
from uuid import uuid4

from fastapi import APIRouter, Cookie, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.ai_client import OpenRouterClient, OpenRouterError
from app.auth import SESSION_COOKIE, User, get_current_user
from app.board import (
    _begin_mutation,
    _column_card_ids,
    _load_board,
    _set_card_order,
    _touch_board,
    _validate_column,
)
from app.database import db_connection

router = APIRouter(prefix="/api/assistant", tags=["assistant"])
MAX_HISTORY_MESSAGES = 12
MAX_OPERATIONS = 10
_histories: dict[str, list[dict[str, str]]] = {}


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class CreateCard(StrictModel):
    type: Literal["create"]
    columnId: str
    title: str = Field(min_length=1)
    details: str = ""

    @field_validator("title")
    @classmethod
    def title_must_not_be_blank(cls, value: str) -> str:
        title = value.strip()
        if not title:
            raise ValueError("Card title cannot be blank")
        return title


class EditCard(StrictModel):
    type: Literal["edit"]
    cardId: str
    title: str | None = Field(default=None, min_length=1)
    details: str | None = None

    @field_validator("title")
    @classmethod
    def title_must_not_be_blank(cls, value: str | None) -> str | None:
        if value is None:
            return None
        title = value.strip()
        if not title:
            raise ValueError("Card title cannot be blank")
        return title

    @model_validator(mode="after")
    def requires_a_change(self):
        if self.title is None and self.details is None:
            raise ValueError("An edit must include title or details")
        return self


class MoveCard(StrictModel):
    type: Literal["move"]
    cardId: str
    columnId: str
    position: int = Field(ge=0)


BoardOperation = Annotated[CreateCard | EditCard | MoveCard, Field(discriminator="type")]
class BoardUpdate(StrictModel):
    operations: list[BoardOperation] = Field(min_length=1, max_length=MAX_OPERATIONS)


class AssistantResult(StrictModel):
    reply: str = Field(min_length=1)
    boardUpdate: BoardUpdate | None = None


class AssistantRequest(StrictModel):
    message: str = Field(min_length=1, max_length=4000)


class AssistantResponse(StrictModel):
    reply: str
    board: dict | None


def clear_session_history(session_id: str) -> None:
    _histories.pop(session_id, None)


def build_prompt(board: dict, history: list[dict[str, str]], message: str) -> str:
    """Build bounded, explicit context for one assistant turn."""
    contract = {
        "reply": "string",
        "boardUpdate": None,
        "or": {
            "operations": [
                {"type": "create", "columnId": "existing column id", "title": "...", "details": "..."},
                {"type": "edit", "cardId": "existing card id", "title": "optional", "details": "optional"},
                {"type": "move", "cardId": "existing card id", "columnId": "existing column id", "position": 0},
            ]
        },
    }
    return (
        "You are a project board assistant. Use only the provided board IDs. "
        "Return one JSON object matching this contract exactly; do not use markdown. "
        f"Contract: {json.dumps(contract)}\n"
        f"Current board: {json.dumps(board, ensure_ascii=False)}\n"
        f"Recent conversation: {json.dumps(history, ensure_ascii=False)}\n"
        f"User message: {message}"
    )


def apply_board_update(user_id: str, update: BoardUpdate) -> dict:
    """Apply all operations inside one SQLite transaction, returning canonical state."""
    with db_connection() as connection:
        board_id = _begin_mutation(connection, user_id)
        for operation in update.operations:
            if isinstance(operation, CreateCard):
                _validate_column(connection, board_id, operation.columnId)
                card_ids = _column_card_ids(connection, board_id, operation.columnId)
                connection.execute(
                    """INSERT INTO cards (board_id, id, column_id, position, title, details)
                       VALUES (?, ?, ?, ?, ?, ?)""",
                    (board_id, f"card-{uuid4().hex}", operation.columnId, len(card_ids), operation.title.strip(), operation.details),
                )
            elif isinstance(operation, EditCard):
                card = connection.execute(
                    "SELECT title, details FROM cards WHERE board_id = ? AND id = ?",
                    (board_id, operation.cardId),
                ).fetchone()
                if card is None:
                    raise HTTPException(status_code=422, detail="AI update referenced an unknown card")
                connection.execute(
                    """UPDATE cards SET title = ?, details = ?,
                       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
                       WHERE board_id = ? AND id = ?""",
                    (operation.title.strip() if operation.title is not None else card["title"],
                     operation.details if operation.details is not None else card["details"], board_id, operation.cardId),
                )
            else:
                _validate_column(connection, board_id, operation.columnId)
                card = connection.execute(
                    "SELECT column_id FROM cards WHERE board_id = ? AND id = ?",
                    (board_id, operation.cardId),
                ).fetchone()
                if card is None:
                    raise HTTPException(status_code=422, detail="AI update referenced an unknown card")
                source_column = card["column_id"]
                source_ids = _column_card_ids(connection, board_id, source_column)
                source_ids.remove(operation.cardId)
                if source_column == operation.columnId:
                    if operation.position > len(source_ids):
                        raise HTTPException(status_code=422, detail="AI update position is out of range")
                    source_ids.insert(operation.position, operation.cardId)
                    _set_card_order(connection, board_id, source_column, source_ids)
                else:
                    target_ids = _column_card_ids(connection, board_id, operation.columnId)
                    if operation.position > len(target_ids):
                        raise HTTPException(status_code=422, detail="AI update position is out of range")
                    connection.execute(
                        "UPDATE cards SET column_id = ?, position = ? WHERE board_id = ? AND id = ?",
                        (operation.columnId, len(target_ids), board_id, operation.cardId),
                    )
                    target_ids.insert(operation.position, operation.cardId)
                    _set_card_order(connection, board_id, source_column, source_ids)
                    _set_card_order(connection, board_id, operation.columnId, target_ids)
        _touch_board(connection, board_id)
        return _load_board(connection, board_id)


@router.post("", response_model=AssistantResponse)
async def assistant_turn(
    request: AssistantRequest,
    user: User = Depends(get_current_user),
    session_id: Annotated[str | None, Cookie(alias=SESSION_COOKIE)] = None,
) -> AssistantResponse:
    # The authenticated opaque session ID is the history key, so conversations cannot
    # be supplied or mixed by the client and disappear when the session ends.
    if not session_id:
        raise HTTPException(status_code=401, detail="Not signed in")
    history = _histories.get(session_id, [])
    with db_connection() as connection:
        from app.board import _ensure_board

        board_id = _ensure_board(connection, user.id)
        board = _load_board(connection, board_id)
    client = OpenRouterClient()
    try:
        raw = await client.complete(build_prompt(board, history, request.message), json_mode=True)
    except OpenRouterError as exc:
        raise HTTPException(status_code=502, detail="AI provider request failed") from exc
    finally:
        await client.close()
    try:
        result = AssistantResult.model_validate_json(raw)
    except Exception as exc:
        raise HTTPException(status_code=502, detail="AI provider returned an invalid response") from exc

    updated_board = None
    if result.boardUpdate is not None:
        try:
            updated_board = apply_board_update(user.id, result.boardUpdate)
        except HTTPException as exc:
            if exc.status_code == 422:
                raise HTTPException(status_code=502, detail="AI proposed an invalid board update") from exc
            raise
    updated_history = [*history, {"role": "user", "content": request.message},
                       {"role": "assistant", "content": result.reply}]
    _histories[session_id] = updated_history[-MAX_HISTORY_MESSAGES:]
    return AssistantResponse(reply=result.reply, board=updated_board)

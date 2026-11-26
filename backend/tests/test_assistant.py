import json

import pytest

import app.assistant as assistant


class FakeOpenRouter:
    responses = []
    prompts = []

    def __init__(self):
        pass

    async def complete(self, prompt, json_mode=False):
        self.prompts.append((prompt, json_mode))
        result = self.responses.pop(0)
        if isinstance(result, Exception):
            raise result
        return result

    async def close(self):
        return None


def configure_provider(monkeypatch, *responses):
    FakeOpenRouter.responses = list(responses)
    FakeOpenRouter.prompts = []
    monkeypatch.setattr(assistant, "OpenRouterClient", FakeOpenRouter)


def sign_in(client):
    return client.post("/api/auth/login", json={"username": "user", "password": "password"})


def test_reply_only_turn_includes_board_and_bounded_session_history(client, monkeypatch):
    configure_provider(
        monkeypatch,
        json.dumps({"reply": "The board has five columns."}),
        json.dumps({"reply": "Here is the follow-up."}),
    )
    sign_in(client)

    first = client.post("/api/assistant", json={"message": "Summarize the board"})
    second = client.post("/api/assistant", json={"message": "What did I ask?"})

    assert first.status_code == 200
    assert first.json() == {"reply": "The board has five columns.", "board": None}
    assert second.status_code == 200
    prompt, json_mode = FakeOpenRouter.prompts[0]
    assert json_mode is True
    assert '"columns"' in prompt and "Summarize the board" in prompt
    next_prompt = FakeOpenRouter.prompts[1][0]
    assert "The board has five columns." in next_prompt
    assert "Summarize the board" in next_prompt
    assert client.get("/api/assistant/history").json() == {
        "messages": [
            {"role": "user", "content": "Summarize the board"},
            {"role": "assistant", "content": "The board has five columns."},
            {"role": "user", "content": "What did I ask?"},
            {"role": "assistant", "content": "Here is the follow-up."},
        ]
    }


def test_applies_create_edit_and_move_operations(client, monkeypatch):
    configure_provider(
        monkeypatch,
        json.dumps(
            {
                "reply": "I updated the card and added a follow-up.",
                "boardUpdate": {
                    "operations": [
                        {"type": "edit", "cardId": "card-1", "title": "Updated roadmap", "details": "AI edit"},
                        {"type": "create", "columnId": "col-discovery", "title": "Review risks", "details": ""},
                        {"type": "move", "cardId": "card-1", "columnId": "col-review", "position": 0},
                    ]
                },
            }
        ),
    )
    sign_in(client)

    response = client.post("/api/assistant", json={"message": "Update the board"})

    assert response.status_code == 200
    body = response.json()
    assert body["board"]["cards"]["card-1"] == {
        "id": "card-1", "title": "Updated roadmap", "details": "AI edit"
    }
    created_id = next(
        card_id for card_id, card in body["board"]["cards"].items() if card["title"] == "Review risks"
    )
    assert created_id in body["board"]["columns"][1]["cardIds"]
    assert body["board"]["columns"][3]["cardIds"][0] == "card-1"

    persisted = client.get("/api/board").json()
    assert persisted == body["board"]


def test_invalid_second_operation_rolls_back_first_operation(client, monkeypatch):
    configure_provider(
        monkeypatch,
        json.dumps(
            {
                "reply": "I could not apply that change.",
                "boardUpdate": {
                    "operations": [
                        {"type": "create", "columnId": "col-discovery", "title": "Temporary"},
                        {"type": "move", "cardId": "unknown-card", "columnId": "col-review", "position": 0},
                    ]
                },
            }
        ),
    )
    sign_in(client)
    before = client.get("/api/board").json()

    response = client.post("/api/assistant", json={"message": "Make two changes"})

    assert response.status_code == 502
    assert client.get("/api/board").json() == before


@pytest.mark.parametrize(
    "provider_result",
    ["not json", '{"reply":"ok","extra":"not allowed"}', '{"reply":"ok","boardUpdate":{"operations":[]}}'],
)
def test_rejects_malformed_or_out_of_contract_model_output(client, monkeypatch, provider_result):
    configure_provider(monkeypatch, provider_result)
    sign_in(client)

    response = client.post("/api/assistant", json={"message": "Hello"})

    assert response.status_code == 502
    assert "invalid response" in response.json()["detail"]
    assert "input_value" not in response.json()["detail"]


def test_provider_failure_is_sanitized(client, monkeypatch):
    from app.ai_client import OpenRouterError

    configure_provider(monkeypatch, OpenRouterError("secret and provider details"))
    sign_in(client)

    response = client.post("/api/assistant", json={"message": "Hello"})

    assert response.status_code == 502
    assert "secret" not in response.text


def test_missing_provider_key_returns_actionable_error(client, monkeypatch):
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    sign_in(client)

    response = client.post("/api/assistant", json={"message": "Hello"})

    assert response.status_code == 503
    assert "Set OPENROUTER_API_KEY in the project-root .env" in response.json()["detail"]


def test_assistant_requires_sign_in(client, monkeypatch):
    configure_provider(monkeypatch, json.dumps({"reply": "should not run"}))

    response = client.post("/api/assistant", json={"message": "Hello"})

    assert response.status_code == 401
    assert FakeOpenRouter.prompts == []


def test_prompt_describes_real_response_shape_without_a_literal_or_field():
    prompt = assistant.build_prompt(
        {"columns": [], "cards": {}}, [], "Say hello without changing the board"
    )

    assert '"boardUpdate":null' in prompt
    assert '"operations"' in prompt
    assert '"or":' not in prompt


def test_history_is_cleared_when_session_ends(client, monkeypatch):
    configure_provider(
        monkeypatch,
        json.dumps({"reply": "private session detail"}),
        json.dumps({"reply": "new session"}),
    )
    sign_in(client)
    client.post("/api/assistant", json={"message": "Remember this"})
    client.post("/api/auth/logout")
    sign_in(client)

    response = client.post("/api/assistant", json={"message": "New conversation"})

    assert response.status_code == 200
    assert "private session detail" not in FakeOpenRouter.prompts[1][0]
    assert "Remember this" not in FakeOpenRouter.prompts[1][0]

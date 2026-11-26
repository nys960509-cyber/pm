# AI assistant API

## Request and response

The signed-in client sends `POST /api/assistant` with:

```json
{"message":"Move the roadmap card to Review and add a risk review task to Discovery"}
```

The server supplies the authenticated user's current board and recent session conversation to OpenRouter. The model must return one JSON object:

```json
{
  "reply":"I moved the roadmap card and added the risk review task.",
  "boardUpdate":{
    "operations":[
      {"type":"move","cardId":"card-1","columnId":"col-review","position":0},
      {"type":"create","columnId":"col-discovery","title":"Review risks","details":""}
    ]
  }
}
```

`boardUpdate` is optional. An update contains 1–10 operations, each of type `create`, `edit`, or `move`. Create uses `columnId`, `title`, and optional `details`; edit uses `cardId` and at least one of `title` or `details`; move uses `cardId`, `columnId`, and a zero-based `position`. Unknown fields, missing IDs, invalid positions, and unknown cards are rejected. Any invalid operation rejects the whole update.

The API responds with `{"reply":"...","board":null}` for reply-only turns. When operations succeed, `board` contains the canonical persisted board returned by the database. The frontend can use that board directly.

Conversation history stays on the backend, keyed to the opaque authenticated session cookie, and the latest 12 messages are sent on each turn. It is cleared on logout and naturally resets when the process restarts. The browser cannot submit or select history for another session.

`GET /api/assistant/history` returns the active session's recent messages so the chat can restore its view after a page reload. It requires the same sign-in cookie.

Provider calls use the backend `OPENROUTER_API_KEY` and `openai/gpt-oss-120b`. The model output is validated before use; all operations apply within one SQLite transaction, so a failed operation rolls back earlier operations in the same response.

# Backend

The backend is a Python FastAPI application. Dependencies are declared in `pyproject.toml` and managed with `uv`. It serves the static frontend at `/`, exposes `GET /api/hello` as a smoke-test endpoint, provides `/api/auth/login`, `/api/auth/me`, and `/api/auth/logout`, and implements authenticated board routes under `/api/board`. The application entry point is `app/main.py` (`app.main:app`).

The MVP auth layer keeps opaque session IDs in an in-memory map and sends the ID in an HttpOnly SameSite=Lax cookie. The hardcoded credentials and session validation stay in `app/auth.py` on the server. `app/database.py` initializes SQLite and enables foreign keys on each connection; `app/board.py` scopes board operations to the session's user ID. `app/assistant.py` implements the authenticated `/api/assistant` route, with session-scoped bounded history and atomic validated board updates.

Run the app from `backend/` with `uv run uvicorn app.main:app --reload`. Backend tests belong in `backend/tests/` and can be run with `uv run pytest`.

Follow the root `AGENTS.md` and the approved `docs/PLAN.md`. Keep secrets out of source and container images; runtime configuration is passed through environment variables.

# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Project Management MVP web app:
- A user can sign in and sees a Kanban board representing their project
- The board has fixed columns that can be renamed
- Cards can be moved with drag and drop, and edited
- An AI chat sidebar can create, edit, and move one or more cards

## Limitations

- Sign in is hardcoded to `user` / `password`, but the database must support multiple users
- One Kanban board per user
- Runs locally in a Docker container

## Technical decisions

- Next.js frontend, built as a static site and served at `/` by a Python FastAPI backend
- Everything is packaged into a Docker container, using `uv` as the Python package manager
- AI calls go through OpenRouter with model `openai/gpt-oss-120b`; `OPENROUTER_API_KEY` is in `.env` at the project root
- SQLite database, created if it doesn't exist
- Start and stop scripts for Mac, PC, and Linux are in `scripts/`

## Commands and gotchas

- `sh scripts/start.sh` builds and runs the app at `http://localhost:8000`. Compose mounts no source code, so rerun it after any frontend or backend change
- Browser tests need a running backend: set `PLAYWRIGHT_BASE_URL`, otherwise Playwright starts the Next.js dev server with no API. The tests edit saved board data, so run them with the `/e2e` skill, not against the `:8000` app
- Backend tests run from `backend/` with `uv run python -m pytest` (plain `uv run pytest` fails to import `app`). Run `npm run build` in `frontend/` first: some tests need the built site
- Lint the backend from `backend/` with `uv run ruff check`
- There are no database migrations (`CREATE TABLE IF NOT EXISTS` only). Applying a schema change means resetting the database, which deletes saved data
- A server run outside Docker does not load `.env`; use `uv run --env-file ../.env ...` from `backend/`

## Color scheme

- Accent Yellow `#ecad0a`: accent lines, highlights
- Blue Primary `#209dd7`: links, key sections
- Purple Secondary `#753991`: submit buttons, important actions
- Dark Navy `#032147`: main headings
- Gray Text `#888888`: supporting text, labels

## Coding standards

- Use latest versions of libraries and idiomatic approaches
- Keep it simple: never over-engineer, no unnecessary defensive programming, no extra features
- Be concise; keep the README minimal; no emojis, ever
- When hitting issues, identify the root cause and prove it with evidence before fixing it; do not guess

## Documentation

Planning and execution documents live in `docs/`. Review `docs/PLAN.md` before proceeding.

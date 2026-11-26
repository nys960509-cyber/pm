# Project Management MVP Plan

## Scope and decisions

Build the existing frontend Kanban demo into a locally run, Docker-packaged project management MVP. The app uses Next.js for the frontend and FastAPI for the API and for serving the built frontend at `/`. Use `uv` for Python dependencies, SQLite for persistent data, and OpenRouter with `openai/gpt-oss-120b` for AI requests. The initial sign-in is hardcoded to username `user` and password `password`; database records should still be associated with a user so multiple users can be supported later. Each user has one board with fixed columns whose names can be changed.

Keep implementation simple and focused on the requirements in the project `AGENTS.md`. Store project planning and execution documents in `docs/`. Do not commit secrets; load `OPENROUTER_API_KEY` from the project-root `.env` at runtime.

## Quality requirements

- Aim for at least 80% unit test coverage for statements, branches, functions, and lines in application code, measured separately for the frontend and backend, when that target is sensible for the code in scope. Exclude generated files, build output, and migrations or schema artifacts from measurement.
- Prioritize meaningful behavior and important error paths. Do not add low-value tests solely to reach a percentage; when 80% is not sensible, document the gap and why.
- Add robust integration tests at subsystem boundaries: frontend-to-API, API-to-SQLite, authentication-to-protected routes, and AI orchestration with a mocked OpenRouter response. Keep unit tests independent of network access and real credentials.
- Add end-to-end tests for the main user journeys, including sign-in, board editing, persistence, and AI-assisted board updates. Run the full suite against the Docker-served app before calling the MVP complete.
- Each implementation phase below has explicit tests and acceptance criteria. Mark checklist items only when completed and record any material deviation in the relevant documentation.

## Part 1: Plan and frontend documentation

- [x] Review the existing project instructions and `docs/PLAN.md`.
- [x] Expand this plan into implementation phases, checklists, tests, and acceptance criteria.
- [x] Record the minimum coverage and integration-testing requirements.
- [x] Add `frontend/AGENTS.md` describing the existing frontend structure and commands.
- [x] Ask the user to review and approve this plan before starting Part 2.

**Tests:** Review the plan against the project requirements and existing frontend files; no application tests are needed for this documentation phase.

**Success criteria:** The plan covers all requested phases and their checks; frontend instructions match the current code; the user has explicitly approved the plan before scaffolding begins.

## Part 2: Docker and backend scaffolding

- [x] Inspect the repository and current frontend build behavior before choosing the container layout.
- [x] Add a minimal FastAPI application under `backend/` and configure `uv` project metadata and dependencies.
- [x] Add Docker configuration to package the API and scaffold static page in one container; the frontend build is planned for Part 3.
- [x] Serve a minimal example page at `/` and expose a hello-world API endpoint.
- [x] Add start and stop scripts for macOS, Windows, and Linux under `scripts/`; document usage and prerequisites.
- [x] Keep runtime configuration, including the OpenRouter key, external to the image and document local `.env` setup.

**Tests:** Backend unit tests for `/` and `/api/hello` (2 passed); `docker compose config --quiet`; successful Docker image build; start script readiness check and HTTP smoke checks for both `/` and `/api/hello`; stop script. PC/Linux script execution was skipped at the user's direction.

**Success criteria:** A developer can build and run the container locally using the documented script, load the example page at `/`, and receive a successful API response. The image does not contain a committed or baked-in API key. **Status:** Complete.

## Part 3: Serve the existing frontend

- [x] Configure Next.js for a static production build compatible with FastAPI serving it at `/`.
- [x] Replace the example page with the existing Kanban demo while preserving its current interactions and visual design.
- [x] Serve the generated static assets through FastAPI and ensure client-side assets load correctly.
- [x] Add/update frontend tests for the board and production build assumptions.
- [x] Add an integration check that exercises the board through the Docker-served root page.

**Tests:** Frontend unit suite: 17 passed, 95.57% statements/lines, 90.69% branches, and 92% functions; backend suite: 5 passed at 100% coverage; ESLint passed; Next static production build passed; Docker image build and root/API smoke checks passed; Playwright against the Docker-served app: 4 passed (render, add/remove card, rename column, drag-and-drop).

**Success criteria:** The existing demo board loads at `/` from the packaged app, all existing board interactions work, and frontend and backend unit coverage each remain at or above 80%. **Status:** Complete.

**Implementation note:** The previous Google-hosted fonts made production builds depend on a Google Fonts network request. The app now uses local system font stacks to keep the static build self-contained; its color palette, layout, and spacing remain unchanged.

## Part 4: Dummy sign-in and sign-out

- [x] Add a sign-in screen for the fixed MVP credentials `user` / `password`.
- [x] Keep the board inaccessible until sign-in succeeds; provide a clear invalid-credentials response.
- [x] Add a sign-out action that returns the user to the sign-in screen.
- [x] Choose and document the simplest session mechanism compatible with the local app and future user-associated data.
- [x] Keep credentials and session handling on the server side; do not treat a frontend-only flag as authentication.

**Tests:** Backend: 9 tests passed at 98.48% measured coverage, including valid/invalid credentials, HttpOnly SameSite cookie, `/api/auth/me` enforcement, logout invalidation, and static app delivery. Frontend: 22 tests passed at 94.77% statements/lines, 86.32% branches, and 93.33% functions. Playwright against Docker: 7 passed, covering signed-out view, invalid login, successful login, session restoration, logout, and board interactions.

**Success criteria:** Only the fixed credentials establish an authenticated session, the board UI remains hidden until the backend confirms the session, `/api/auth/me` rejects missing or invalid sessions, and logout invalidates the session. Authentication behavior is consistent across API and UI. The MVP keeps opaque session IDs in an in-memory backend store and sets them in an HttpOnly, SameSite=Lax cookie; the store resets when the app restarts. Board data remains a static demo until the backend integration phases. **Status:** Complete. Coverage was above 80% with tests aimed at the auth flows; the percentage is a target, not a gate.

## Part 5: Database model proposal and approval

- [x] Propose a normalized SQLite schema for users, one board per user, fixed board columns, cards, and card ordering.
- [x] Include stable IDs, foreign keys, uniqueness constraints, and ordering fields needed for board updates.
- [x] Save a machine-readable schema proposal as JSON in `docs/` and explain the design and key tradeoffs in a short Markdown document in `docs/`.
- [x] Check the proposal against the frontend board shape and the planned AI update operations.
- [x] Ask the user to review and sign off on the schema before implementing database-backed board routes.

**Tests:** Validate that the JSON parses and matches the documented entities/constraints; review examples for empty board, populated board, reordered cards, and two distinct users.

**Success criteria:** The JSON and documentation agree, support one board per user and fixed columns with editable names, and receive explicit user approval before Part 6. **Status:** Complete; user approved.

## Part 6: Persistent backend board API

- [x] Implement SQLite initialization so the database and required schema are created when absent.
- [x] Add authenticated routes to read a user's board and update its columns/cards, including rename, create, edit, delete, and move/reorder operations.
- [x] Validate request payloads and return consistent errors for invalid IDs or malformed updates.
- [x] Ensure each operation is scoped to the authenticated user and respects the one-board-per-user rule.
- [x] Add backend unit and integration coverage for persistence and isolation.

**Tests:** Backend suite: 15 passed with 95% overall measured coverage, including fresh database/schema creation, foreign-key enforcement, board seed-once, column rename, card CRUD, same/cross-column reorder, invalid input/IDs, persistence, and cross-user isolation. Docker HTTP integration passed for auth and mutations; a separate Compose project verified a card edit and order persisted across container restart. Docker image build and Compose config passed.

**Success criteria:** A fresh local database initializes automatically; authenticated clients can read and modify only their own board; data survives application restart; tests cover normal and failure paths. **Status:** Complete.

## Part 7: Frontend connected to backend

- [x] Replace in-memory demo state with backend-loaded board state.
- [x] Connect sign-in, sign-out, board read, column rename, and card create/edit/delete/move actions to the API.
- [x] Add concise loading, empty, and error states that let a user recover from API failures.
- [x] Ensure successful mutations update the UI and persisted board consistently.
- [x] Add integration tests for the frontend/API boundary.

**Tests:** Frontend unit suite: 35 passed with 92.19% statements/lines, 86.44% branches, and 88.88% functions; API client request/error cases and board load/mutation UI behavior are covered. ESLint and TypeScript checks passed. Next static production build and Docker image build passed. Playwright against a fresh isolated Docker app with SQLite: 9 passed, including sign-in, invalid credentials, session restore/logout, card create/delete/edit, column rename, moving into Discovery on the selected side of a card, dropping into Review's open column area, and persistence after reload. The isolated test Compose project and volume were removed afterward.

**Implementation decisions:** Columns stay fixed and only cards are draggable. Drag targeting uses the droppable under the pointer, preferring a card when the pointer overlaps both a card and its column; nearest-corner matching is a fallback when the pointer is outside all droppable areas. Dropping on the upper/lower half of a card inserts before/after it; dropping on open column space appends. Each successful mutation replaces the frontend board with the canonical board returned by the API. Failed saves leave the user's draft in place and show an error; column renames save on Enter or blur rather than on every keystroke.

**Runtime note:** Rebuilt the default local Docker app with the current frontend after the drag fix. The existing `pm-data` SQLite volume was preserved; the isolated test volume was removed.

**Success criteria:** Board state comes from SQLite through the API, edits persist after reload, and errors do not silently discard user changes. The primary flows pass against the Docker-served app. **Status:** Complete.

## Part 8: OpenRouter connectivity

- [x] Add a small backend AI client configured from `OPENROUTER_API_KEY` and the specified model `openai/gpt-oss-120b`.
- [x] Keep provider calls on the backend and avoid exposing the API key to the browser or logs.
- [x] Add a minimal backend path for a connectivity check or development-only smoke operation without exposing it as an unnecessary user feature.
- [x] Make real-provider checks opt-in so routine tests do not require credentials or network access.

**Tests:** Backend suite in the Python 3.12 Docker environment: 19 passed, 89% overall measured coverage. New mocked HTTP tests cover request construction, success, provider errors, malformed responses, and missing credentials. After the key was added to the root `.env`, `docker compose exec -T app python -m app.ai_smoke` passed with `2 + 2 = 4`.

**Success criteria:** Automated tests remain deterministic and do not need the real key; no secret is returned to the client or logged. **Status:** Complete.

**Implementation note:** The opt-in check is `uv run python -m app.ai_smoke` from `backend/`; it loads the project-root `.env` and does not add a public API endpoint. Setup is documented in `docs/OPENROUTER.md`.

## Part 9: Structured AI board assistant API

- [x] Define and document the structured response contract containing an assistant reply and an optional board update.
- [x] Send the current authenticated user's board, question, and conversation history to the model for each assistant turn.
- [x] Validate model output against the response contract before applying any board update.
- [x] Apply valid updates through the same persistence and ownership rules as regular board changes; reject invalid or unauthorized operations without partial writes.
- [x] Keep conversation history scoped to the active user/session and bound it to a reasonable size.

**Tests:** Backend suite in the Python 3.12 Docker environment: 29 passed, 88% overall measured coverage. Mocked-provider tests cover reply-only/context, create/edit/move updates, malformed output, provider failure, sign-in enforcement, logout history clearing, persistence, and rollback when a later operation is invalid.

**Success criteria:** Each request includes the authenticated user's current board and session history; the response follows the schema; valid updates persist atomically and invalid output leaves the board unchanged. **Status:** Complete.

**Implementation note:** The API contract and operation constraints are documented in `docs/AI-ASSISTANT.md`. The response returns the canonical board after a successful update and `board: null` for reply-only turns.

## Part 10: AI chat sidebar and end-to-end behavior

- [x] Add a sidebar chat widget that fits the existing board visual language and works at desktop and narrow viewport sizes.
- [x] Support sending messages, rendering assistant replies, and showing a useful in-progress or error state.
- [x] Render conversation history for the active session and allow the user to continue the conversation.
- [x] Apply board changes returned by the backend and refresh the visible board automatically.
- [x] Make AI-applied changes clear in the chat and board without adding unrequested settings or workflow steps.

**Tests:** Frontend unit suite: 41 passed, 92.91% statements/lines, 87.79% branches, and 90.16% functions. ESLint, TypeScript, and Next static production build passed. Docker-served Playwright suite: 13 passed, covering reply-only chat, AI board refresh, failed request recovery, keyboard send, and narrow viewport layout alongside existing sign-in and board journeys. Backend suite: 29 passed at 88% overall measured coverage, including session history access. The temporary Docker test volume was removed after testing.

**Success criteria:** A signed-in user can chat with the assistant, see responses, and observe valid card creation/edit/move changes on the board without reloading. The Docker-based app and test suite pass; the OpenRouter connectivity smoke test passed separately in Part 8. **Status:** Complete.

**Implementation note:** The sidebar restores messages through the authenticated `GET /api/assistant/history` endpoint. It uses the board returned by a successful assistant update as canonical state. The columns retain a five-stage drag surface while cards wrap their actions within narrower desktop layouts.

## Approval gates

1. The user reviews and approves this plan before Part 2 begins.
2. The user reviews and approves the proposed database schema before Part 6 begins.

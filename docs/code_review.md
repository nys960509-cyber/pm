# Code review

Date: 2026-11-26. Commit reviewed: `8065a43`.

## Summary

The MVP meets its main requirements and has a sound core: parameterized SQL, board queries scoped to the signed-in user, all-or-nothing AI updates, and a server-side API key. Earlier today all tests passed (41 frontend unit, 31 backend, 13 browser), as did one live AI create, edit, and move run.

The review found 2 high, 8 medium, and 11 low priority issues, plus cleanup in code, tests, and docs. Fix the two high priority issues first: the app is published on all network interfaces with known credentials, and the UI silently discards changes made while another change is saving.

## Scope and method

- Read the backend and frontend application code, tests, Docker and Compose files, scripts, configuration, and docs. Lock files and static assets were not read line by line.
- Reproduced backend behavior in a temporary container, and browser behavior in Chromium against a separate Compose project that was removed afterwards. The saved board was not changed.
- Ran `npm audit`, `pip-audit` on the locked backend dependencies, Ruff, and a git history search for OpenRouter keys and committed `.env` files.
- Evidence labels: **Reproduced** means the behavior was observed. **Read** means it follows from the code or configuration and was not exercised.
- Not covered: Windows and Linux scripts (read only), browsers other than Chromium, real touch devices, screen readers, load testing, and prompt injection against the real model.

## Action list

| ID | Priority | Action | Effort |
|----|----------|--------|--------|
| H1 | High | Publish the app on localhost only | Small |
| H2 | High | Stop discarding changes made during a save | Medium |
| M1 | Medium | Return to sign-in when the session expires | Small |
| M2 | Medium | Show readable validation errors | Small |
| M3 | Medium | Upgrade vulnerable frontend dependencies | Small |
| M4 | Medium | Build the image from `uv.lock` | Small |
| M5 | Medium | Harden the AI prompt and response format | Medium |
| M6 | Medium | Limit text field sizes | Small |
| M7 | Medium | Support keyboard and touch drag | Medium |
| M8 | Medium | Make the chat log scroll | Small |
| L1 | Low | Fix server error on non-ASCII sign-in | Small |
| L2 | Low | Discard AI turns that finish after logout | Small |
| L3 | Low | Keep history from overlapping AI turns | Small |
| L4 | Low | Return one error type for bad AI updates | Small |
| L5 | Low | Move AI database writes off the event loop | Small |
| L6 | Low | Expire sessions and return the real username | Small |
| L7 | Low | Log AI provider failures | Small |
| L8 | Low | Run the container as a non-root user | Small |
| L9 | Low | Decide whether API docs stay public | Small |
| L10 | Low | Fix the layout at 1280px width | Small |
| L11 | Low | Review gray text contrast and empty card details | Small |

## High priority

### H1. App is reachable beyond localhost with known credentials

- Location: `compose.yaml:5`
- Evidence (Reproduced): Docker publishes `0.0.0.0:8000`. Signing in through the machine's network address returned 200. Access from a second device was not tested and a firewall may block it.
- Impact: anyone who can reach the port can sign in with `user` / `password`, read and change the board, and spend the OpenRouter key through the chat.
- Action: change the mapping to `"127.0.0.1:${PM_PORT:-8000}:8000"`.

### H2. Changes made during a save are silently discarded

- Location: `frontend/src/components/KanbanBoard.tsx:75`, `:90`, `:96`
- Evidence (Reproduced): while a column rename was saving, clicking Remove sent no request and showed no error. While a delete was saving, a second column rename appeared in the input but reverted after reload.
- Cause: `commit` returns `false` immediately when `isSaving` is true, and callers ignore the result.
- Action: queue mutations so they run one after another (a promise chain in `commit` is enough). Add a test that makes a second change while the first is pending.

## Medium priority

### M1. Expired session leaves the user stuck on the board

- Location: `frontend/src/lib/api.ts:13`, `frontend/src/components/AuthGate.tsx`
- Evidence (Reproduced): with the session cookie removed, deleting a card showed "Not signed in" and the board stayed. Sessions are in memory, so every restart causes this for open tabs.
- Action: on any 401 from the API client, switch `AuthGate` to the signed-out state.

### M2. Validation errors display as `[object Object]`

- Location: `frontend/src/lib/api.ts:16`, `frontend/src/components/KanbanCard.tsx:27`
- Evidence (Reproduced): saving a card with a title of only spaces showed `[object Object]`. FastAPI returns `detail` as a list for 422 responses.
- Action: use `detail` only when it is a string, and block blank titles in the edit form.

### M3. Frontend dependencies have known vulnerabilities

- Location: `frontend/package.json`, `frontend/package-lock.json`
- Evidence (Reproduced with `npm audit`): 25 findings (4 critical, 14 high, 6 moderate, 1 low). Without dev dependencies: 6 (1 critical, 4 high, 1 moderate). `pip-audit` found nothing in the backend.
- Impact: the final image serves static files and contains no Node.js, so the Next.js server advisories do not apply to the packaged app. The development server and test tools on a developer machine are the exposure.
- Action: upgrade `next` and `eslint-config-next` to 16.4.6 or later, run `npm audit fix`, then run all tests and `npm audit` again.

### M4. Docker build ignores the lock file

- Location: `Dockerfile:20-23`
- Evidence (Read): only `pyproject.toml` is copied before `uv sync`, so each fresh build can resolve different versions from the ones tested.
- Action: copy `backend/uv.lock` and run `uv sync --locked --no-dev --no-install-project`.

### M5. AI contract relies on prompt wording

- Location: `backend/app/assistant.py:116-131`, `backend/app/ai_client.py:25-30`
- Evidence (Read): instructions, board JSON, history, and the user message are joined into one `user` message. `response_format` is `json_object`, so the provider does not enforce the schema.
- Impact: invalid replies become 502 errors. Text inside a card could be read as an instruction and cause unwanted create, edit, or move operations (not tested).
- Action: put the rules in a `system` message and send history as separate messages. Use a `json_schema` response format built from `AssistantResult` if OpenRouter supports it for this model (check first). Keep the Pydantic validation.

### M6. Text fields have no size limits

- Location: `backend/app/board.py:31-71`, `backend/app/assistant.py:34-76`
- Evidence (Reproduced): a 1,000,000 character title and details, and a 100,000 character column title, were accepted. The next AI prompt was 2,102,373 characters.
- Impact: slower UI, higher AI cost, and likely AI failures.
- Action: add `max_length` to title and details fields in both the REST and AI models.

### M7. Cards cannot be moved by keyboard or touch

- Location: `frontend/src/components/KanbanBoard.tsx:50-54`, `frontend/src/components/KanbanCard.tsx:32-43`
- Evidence (Reproduced): a focused card (`role="button"`) did not move with Space and arrow keys. In emulated touch at 390px, dragging scrolled the page, fired `pointercancel`, and sent no move request.
- Cause: only `PointerSensor` is registered and cards have `touch-action: auto`.
- Action: add `KeyboardSensor` with `sortableKeyboardCoordinates`, and move the drag listeners to a drag handle with `touch-action: none`. A handle also avoids buttons nested inside a button role.

### M8. Chat panel grows instead of scrolling

- Location: `frontend/src/components/AssistantChat.tsx:60`, `:69`
- Evidence (Reproduced): with 12 messages in an 800px tall window, the panel was 2272px tall and the log did not scroll.
- Action: give the panel a maximum height, add `min-h-0` to the log, and scroll to the newest message.

## Low priority

| ID | Location | Finding and evidence | Action |
|----|----------|----------------------|--------|
| L1 | `backend/app/auth.py:35-36` | Reproduced: a username such as `usér` returns 500 because `compare_digest` rejects non-ASCII strings. | Compare UTF-8 encoded bytes. |
| L2 | `backend/app/assistant.py:202-244` | Reproduced: logging out during a pending turn still applied the change and stored history for the ended session. | Check the session again after the provider call. |
| L3 | `backend/app/assistant.py:202-244` | Reproduced: two overlapping turns in one session (possible with two tabs) kept only the second exchange. | Read the history again before appending. |
| L4 | `backend/app/assistant.py:236-241` | Reproduced: an unknown column returns 404 "Column not found"; an unknown card returns 502. Neither saves changes. | Map both to the 502 response. |
| L5 | `backend/app/assistant.py:193-237` | Reproduced: with the database locked for 3 seconds, `/api/hello` took 3.1 seconds. Synchronous SQLite runs inside an async route. | Run the database calls in a thread pool. |
| L6 | `backend/app/auth.py:11`, `:30` | Reproduced: 50 logins left 51 live sessions. Read: every user ID is returned with the username `user`. | Add expiry; store the username with the session before adding users. |
| L7 | `backend/app/assistant.py:211-217`, `backend/app/ai_client.py:44-46` | Read: provider errors are not logged, and "not configured" is detected by matching message text. | Log the status code without secrets; use a separate exception class. |
| L8 | `Dockerfile` | Reproduced: the running container is `uid=0`. | Add a non-root `USER`. Existing `/data` volumes need their ownership changed. |
| L9 | `backend/app/main.py:19` | Reproduced: `/docs` and `/openapi.json` need no sign-in. | Keep for local development, or disable. |
| L10 | `frontend/src/components/KanbanBoard.tsx:203-211` | Reproduced at 1280px: column titles are clipped, card buttons overflow, and words break mid-word. The count also reads "1 cards". | Use fewer columns per row or a scrolling board until wider screens; fix the plural. |
| L11 | `frontend/src/app/globals.css:10`, `frontend/src/components/KanbanBoard.tsx:119` | Read: `#888888` on white is about 3.5:1, below the 4.5:1 guideline for small text. The UI saves "No details yet." for empty details, while the API and AI save an empty string. | Decide whether to darken the brand gray; store empty details and show placeholder text. |

## Code quality

| Finding | Action |
|---------|--------|
| `apply_board_update` repeats the create, edit, and move SQL from `board.py` and imports its private functions. Blank-title validators are repeated. | Move board operations into shared functions that take a connection; use one constrained title type. |
| Imports inside functions (`auth.py:67`, `assistant.py:204`) work around module dependencies. | Resolve during the refactor above. |
| `moveCard` and `createId` in `kanban.ts` are used only by their tests, and `initialData` only by tests. This inflates coverage. | Delete the unused functions; move the sample data to test support. |
| `frontend/public/*.svg` is unused, and the `start` script (`next start`) does not suit a static export. | Delete both. |
| `AuthGate` calls `fetch` directly instead of using `api.ts`. | Route auth calls through the client (helps M1). The client must accept the empty 204 logout response. |
| `_set_card_order` updates `updated_at` on every card in the column. | Update it only for the changed card, or document the meaning. |
| Ruff reports 17 findings (8 `B008`, 5 unsorted imports, 4 others). | Use `Annotated[..., Depends(...)]`, then run `ruff check --fix` and fix the rest. |
| `.dockerignore` does not exclude `frontend/coverage`, `frontend/test-results`, local databases, or `.env.*` files. | Add them so they stay out of the build context. |

## Testing

| Finding | Action |
|---------|--------|
| No test covers H2, M1, M2, or the low priority backend bugs. | Add a failing test with each fix. |
| Reproduced: without `PLAYWRIGHT_BASE_URL`, the sign-in test fails because no backend runs. `npm run test:all` uses the same setup. | Start the Compose app from the Playwright config, or require the variable. |
| Plain `uv run pytest` cannot import `app`. | Add `pythonpath = ["."]` to the pytest settings. |
| Two tests in `test_main.py` need a built frontend. | Point `STATIC_DIR` at a test fixture, or document the build step. |
| `frontend/test-results/.last-run.json` is tracked, and a failing run changed it. | Remove it from git and ignore `test-results/`. |
| Browser tests fake the assistant; the live check is manual. | Add an opt-in live test for create, edit, and move. |
| No CI or coverage thresholds. | Add them if the repository is shared. |

The browser tests passed twice in a row on the same database.

## Documentation

| Location | Problem | Action |
|----------|---------|--------|
| `AGENTS.md` "Starting Point" | Describes a frontend-only demo. | Remove; fix "SQLLite". |
| `docs/DATABASE.md` | Still titled as a proposal; says the AI conversation is sent with each request. | Describe the implemented schema and server-held history. |
| `frontend/AGENTS.md` | Wrong about font variables, auth calls in `api.ts`, and what `page.tsx` renders. | Update. |
| `backend/AGENTS.md` | Gives `uv run pytest`, which fails. | Use `uv run python -m pytest`. |
| `frontend/README.md` | Does not mention the backend. | Point to `docs/SETUP.md`. |
| `docs/PLAN.md` | Records 29 backend tests; there are now 31. | Leave as history, or note the current count. |
| `CLAUDE.md` and `AGENTS.md` | Two copies of the same requirements can drift. | Import `AGENTS.md` from `CLAUDE.md` with `@AGENTS.md`. |

## Suggested order

1. H1, M4, L1, L4: small, isolated fixes.
2. H2, M1, M2: data loss and error handling in the frontend, with tests.
3. M3, M6, M8: dependency upgrade, size limits, chat scrolling.
4. M5 and the board operations refactor, then L2, L3, L5, L7.
5. M7, L10, and the remaining cleanup and docs.

## What works well

- All SQL is parameterized, and every board query is scoped by the session's user.
- AI output is validated with unknown fields rejected, and a failed operation rolls back the whole update.
- The session cookie is HttpOnly with SameSite=Lax, and a `text/plain` POST is rejected, which blocks simple cross-site form writes.
- The API key stays on the server. The history search found no OpenRouter key and no committed `.env`.
- Tests run without network access or real credentials, and the code is small and easy to follow.

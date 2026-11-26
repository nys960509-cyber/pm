# Frontend

This directory contains the Next.js Kanban Studio frontend. The board loads and saves through the FastAPI API, while the root page checks the server session before rendering it. Sign-in and sign-out call the backend auth endpoints. Signed-in users also get a chat sidebar connected to the session-scoped assistant API.

## Current structure

- `src/app/page.tsx` renders the Kanban board at `/`.
- `src/app/layout.tsx` defines the root HTML layout, page metadata, and Manrope/Space Grotesk font variables.
- `src/app/globals.css` contains the global styles and theme variables.
- `src/components/KanbanBoard.tsx` owns the API-loaded board state, column rename, card CRUD, drag-and-drop coordination, and assistant board refresh.
- `src/components/AssistantChat.tsx` loads the active session conversation, sends messages, and renders assistant replies, loading, and error states.
- `src/components/AuthGate.tsx` checks `/api/auth/me`, renders the sign-in form while signed out, and calls the backend login/logout endpoints.
- `src/components/KanbanColumn.tsx`, `KanbanCard.tsx`, `KanbanCardPreview.tsx`, and `NewCardForm.tsx` render the board and its current interactions. Drag-and-drop uses `@dnd-kit`.
- `src/lib/kanban.ts` defines the `Card`, `Column`, and `BoardData` types, sample board data for tests, card movement logic, and ID generation.
- `src/lib/api.ts` contains the same-origin authenticated board, auth, and assistant API client calls.
- `src/**/*.test.ts(x)` contains Vitest unit/component tests. `src/test/setup.ts` configures the test environment.
- `tests/kanban.spec.ts` contains Playwright browser tests. `playwright.config.ts` starts the Next.js development server for those tests.
- `next.config.ts` enables static export. `npm run build` writes the deployable site to `out/`.

## Commands

Run from `frontend/`:

- `npm run dev` starts the Next.js development server.
- `npm run build` creates a production build.
- `npm run lint` runs ESLint.
- `npm run test:unit` runs Vitest once.
- `npm run test:e2e` runs Playwright tests.
- `npm run test:all` runs the unit and browser test suites.

Vitest is configured for `src/**/*.{test,spec}.{ts,tsx}` with jsdom and reports text and HTML coverage. Playwright targets Chromium at `http://127.0.0.1:3000` by default; set `PLAYWRIGHT_BASE_URL` to test an already running deployment such as the Docker-served app.

## Working guidance

- Follow the root `AGENTS.md` and the approved `docs/PLAN.md`; keep project documentation in `docs/`.
- Preserve TypeScript types for board data and keep board behavior in small, testable functions where practical.
- Keep API credentials and provider calls out of browser code. When backend integration is added, use the backend API rather than storing durable board state only in React state.
- Add or update unit and browser/integration tests with behavior changes. The project target is at least 80% unit coverage for statements, branches, functions, and lines, alongside robust integration coverage.
- Keep UI changes aligned with the project color scheme and avoid adding features outside the MVP requirements.

# Local setup

## Requirements

- Docker Desktop on macOS or Windows, or Docker Engine with the Compose plugin on Linux.
- A shell for the matching script: `sh` on macOS/Linux, PowerShell or Command Prompt on Windows.

## Start and stop

Run the matching start script from any directory:

- macOS/Linux: `sh scripts/start.sh`
- Windows PowerShell: `./scripts/start.ps1`
- Windows Command Prompt: `scripts\\start.bat`

The start script builds the container and starts it after its health check passes. Open `http://localhost:8000` to sign in and use the Kanban demo. For this MVP, use username `user` and password `password`. The API smoke endpoint is available at `GET /api/hello`. Set `PM_PORT` before starting to use a different host port.

Sign-in uses a backend session stored in memory and an HttpOnly cookie. The session ends when you sign out or restart the app.

Stop with `sh scripts/stop.sh`, `./scripts/stop.ps1`, or `scripts\\stop.bat`, respectively. Stopping preserves the named database volume.

The root `.env` file is optional until using AI. To enable the chat assistant, add `OPENROUTER_API_KEY=your_key` there and restart the app; Compose passes it to the container at runtime. The `.env` file is ignored by Git and excluded from the image build context. Without a key, the chat reports that AI is not configured. To run the opt-in live connectivity check from `backend/`, run `uv run python -m app.ai_smoke`; see [OpenRouter connectivity](OPENROUTER.md).

To run browser tests against the packaged app, start it first and set `PLAYWRIGHT_BASE_URL=http://localhost:8000` when running `npm run test:e2e` from `frontend/`. Without that variable, Playwright starts the Next.js development server.

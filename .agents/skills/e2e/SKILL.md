---
name: e2e
description: Run the Playwright browser tests against an isolated copy of the Docker app. Use to verify a change end to end, or when asked to run e2e or browser tests.
---

The tests rename, edit, and move cards, so never point them at the default app on port 8000, which holds the user's saved board. Use the separate `pm-e2e` Compose project, which has its own database volume.

1. From the repository root, clear any leftover test project, then build and start a fresh one:

   ```sh
   docker compose -p pm-e2e down -v
   PM_PORT=8001 docker compose -p pm-e2e up --build -d --wait
   ```

2. From `frontend/`, run the tests. Pass extra Playwright arguments after `--`:

   ```sh
   PLAYWRIGHT_BASE_URL=http://localhost:8001 npm run test:e2e -- $ARGUMENTS
   ```

   If the browser executable is missing, run `npx playwright install chromium` and retry.

3. Always remove the test project afterwards, even if tests fail. Keep `-p pm-e2e`: without it, `down -v` deletes the user's database.

   ```sh
   docker compose -p pm-e2e down -v
   ```

4. `frontend/test-results/.last-run.json` is tracked in git. If the run changed it, restore it with `git restore frontend/test-results/.last-run.json`.

Report which tests passed and failed, with the failure output.

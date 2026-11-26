# Server scripts

This directory contains Docker Compose start and stop wrappers for macOS/Linux (`.sh`) and Windows (`.bat` and `.ps1`). Scripts run Compose from the repository root so they can be launched from any current directory. Keep the wrappers small and consistent; Docker Compose is the shared lifecycle implementation.

Follow the root `AGENTS.md` and `docs/PLAN.md`. Do not remove the persistent database volume as part of the normal stop operation.

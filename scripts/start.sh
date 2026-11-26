#!/bin/sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
PROJECT_DIR=$(dirname "$SCRIPT_DIR")
cd "$PROJECT_DIR"
docker compose up --build -d --wait
printf 'Project Management MVP is running at http://localhost:%s\n' "${PM_PORT:-8000}"

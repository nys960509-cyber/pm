from contextlib import asynccontextmanager
from pathlib import Path
import os

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles
from app.auth import router as auth_router
from app.assistant import router as assistant_router
from app.board import router as board_router
from app.database import initialize_database


@asynccontextmanager
async def lifespan(_app: FastAPI):
    initialize_database()
    yield


app = FastAPI(title="Project Management MVP API", lifespan=lifespan)
app.include_router(auth_router)
app.include_router(assistant_router)
app.include_router(board_router)
REPO_ROOT = Path(__file__).resolve().parents[2]


def resolve_static_dir() -> Path:
    static_dir = Path(os.environ.get("STATIC_DIR", REPO_ROOT / "frontend" / "out"))
    if static_dir.is_dir():
        return static_dir
    return Path(__file__).resolve().parents[1] / "static"


STATIC_DIR = resolve_static_dir()


@app.get("/api/hello")
def hello() -> dict[str, str]:
    return {"message": "Hello from the Project Management API"}


app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="frontend")

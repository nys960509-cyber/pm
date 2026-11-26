import secrets
from typing import Annotated

from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, status
from pydantic import BaseModel

router = APIRouter(prefix="/api/auth", tags=["auth"])
SESSION_COOKIE = "pm_session"
DEMO_USERNAME = "user"
DEMO_PASSWORD = "password"
_sessions: dict[str, str] = {}


class Credentials(BaseModel):
    username: str
    password: str


class User(BaseModel):
    id: str
    username: str


def get_current_user(
    session_id: Annotated[str | None, Cookie(alias=SESSION_COOKIE)] = None,
) -> User:
    user_id = _sessions.get(session_id or "")
    if user_id is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Not signed in")
    return User(id=user_id, username=DEMO_USERNAME)


@router.post("/login", response_model=User)
def login(credentials: Credentials, response: Response) -> User:
    valid_username = secrets.compare_digest(credentials.username, DEMO_USERNAME)
    valid_password = secrets.compare_digest(credentials.password, DEMO_PASSWORD)
    if not (valid_username and valid_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password",
        )

    session_id = secrets.token_urlsafe(32)
    _sessions[session_id] = "user"
    response.set_cookie(
        key=SESSION_COOKIE,
        value=session_id,
        httponly=True,
        samesite="lax",
        path="/",
    )
    return User(id="user", username=DEMO_USERNAME)


@router.get("/me", response_model=User)
def me(user: Annotated[User, Depends(get_current_user)]) -> User:
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(
    response: Response,
    session_id: Annotated[str | None, Cookie(alias=SESSION_COOKIE)] = None,
) -> Response:
    if session_id:
        _sessions.pop(session_id, None)
        from app.assistant import clear_session_history

        clear_session_history(session_id)
    response.delete_cookie(key=SESSION_COOKIE, path="/", httponly=True, samesite="lax")
    response.status_code = status.HTTP_204_NO_CONTENT
    return response

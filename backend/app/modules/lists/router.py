from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.modules.auth.dependencies import get_current_user
from backend.app.modules.auth.models import User
from backend.app.modules.glossary.exceptions import UserWordNotFoundError
from backend.app.modules.glossary.schemas import UserWordList
from backend.app.modules.lists import service
from backend.app.modules.lists.exceptions import (
    WordListNameTakenError,
    WordListNotFoundError,
)
from backend.app.modules.lists.schemas import WordListRead, WordListWrite

# Every route takes CurrentUser, so every route requires a valid token.
router = APIRouter(prefix="/lists", tags=["lists"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_user)]


def _list_not_found() -> HTTPException:
    return HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="List not found")


def _saved_word_not_found() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="Saved word not found",
    )


def _name_taken() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_409_CONFLICT,
        detail="A list with this name already exists",
    )


@router.get("", response_model=list[WordListRead])
def list_lists(user: CurrentUser, db: DbSession) -> list[WordListRead]:
    return service.list_lists(db, user)


@router.post("", response_model=WordListRead, status_code=status.HTTP_201_CREATED)
def create_list(
    payload: WordListWrite, user: CurrentUser, db: DbSession
) -> WordListRead:
    try:
        return service.create_list(db, user, payload.name, payload.description)
    except WordListNameTakenError as exc:
        raise _name_taken() from exc


@router.patch("/{list_id}", response_model=WordListRead)
def update_list(
    list_id: UUID,
    payload: WordListWrite,
    user: CurrentUser,
    db: DbSession,
) -> WordListRead:
    # Only touch the description when the body names it.
    changes = (
        {"description": payload.description}
        if "description" in payload.model_fields_set
        else {}
    )
    try:
        return service.update_list(db, user, str(list_id), payload.name, **changes)
    except WordListNotFoundError as exc:
        raise _list_not_found() from exc
    except WordListNameTakenError as exc:
        raise _name_taken() from exc


@router.delete("/{list_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_list(list_id: UUID, user: CurrentUser, db: DbSession) -> Response:
    try:
        service.delete_list(db, user, str(list_id))
    except WordListNotFoundError as exc:
        raise _list_not_found() from exc

    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{list_id}/words", response_model=UserWordList)
def list_words(
    list_id: UUID,
    user: CurrentUser,
    db: DbSession,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> UserWordList:
    try:
        return service.list_words(db, user, str(list_id), limit, offset)
    except WordListNotFoundError as exc:
        raise _list_not_found() from exc


@router.put(
    "/{list_id}/words/{user_word_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def add_word(
    list_id: UUID,
    user_word_id: UUID,
    user: CurrentUser,
    db: DbSession,
) -> Response:
    try:
        service.add_word(db, user, str(list_id), str(user_word_id))
    except WordListNotFoundError as exc:
        raise _list_not_found() from exc
    except UserWordNotFoundError as exc:
        raise _saved_word_not_found() from exc

    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete(
    "/{list_id}/words/{user_word_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def remove_word(
    list_id: UUID,
    user_word_id: UUID,
    user: CurrentUser,
    db: DbSession,
) -> Response:
    try:
        service.remove_word(db, user, str(list_id), str(user_word_id))
    except WordListNotFoundError as exc:
        raise _list_not_found() from exc
    except UserWordNotFoundError as exc:
        raise _saved_word_not_found() from exc

    return Response(status_code=status.HTTP_204_NO_CONTENT)

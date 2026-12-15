from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.modules.auth.dependencies import get_current_user
from backend.app.modules.auth.models import User
from backend.app.modules.dictionary.dependencies import (
    get_dictionary_provider,
    get_fallback_dictionary_provider,
)
from backend.app.modules.dictionary.exceptions import (
    DictionaryProviderError,
    WordNotFoundError,
)
from backend.app.modules.dictionary.providers.base import DictionaryProvider
from backend.app.modules.glossary import service
from backend.app.modules.glossary.exceptions import (
    InvalidDefinitionError,
    UserWordNoteNotFoundError,
    UserWordNotFoundError,
    WordAlreadySavedError,
)
from backend.app.modules.glossary.schemas import (
    UserWordCreate,
    UserWordList,
    UserWordNoteCreate,
    UserWordNoteRead,
    UserWordNoteUpdate,
    UserWordRead,
    UserWordUpdate,
)

# Every route takes CurrentUser, so every route requires a valid token.
router = APIRouter(prefix="/glossary", tags=["glossary"])

DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_user)]
DictionaryProviderDep = Annotated[DictionaryProvider, Depends(get_dictionary_provider)]
FallbackDictionaryProviderDep = Annotated[
    DictionaryProvider | None,
    Depends(get_fallback_dictionary_provider),
]

SAVED_WORD_NOT_FOUND = "Saved word not found"


def _saved_word_not_found() -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail=SAVED_WORD_NOT_FOUND,
    )


@router.post(
    "/words",
    response_model=UserWordRead,
    status_code=status.HTTP_201_CREATED,
)
def save_word(
    payload: UserWordCreate,
    user: CurrentUser,
    db: DbSession,
    provider: DictionaryProviderDep,
    fallback_provider: FallbackDictionaryProviderDep,
) -> UserWordRead:
    try:
        user_word = service.save_word(
            db=db,
            user=user,
            payload=payload,
            provider=provider,
            fallback_provider=fallback_provider,
        )
    except WordNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Word not found",
        ) from exc
    except DictionaryProviderError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Dictionary provider unavailable",
        ) from exc
    except WordAlreadySavedError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Word already saved",
        ) from exc
    except InvalidDefinitionError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Definition does not belong to this word",
        ) from exc

    return service.user_word_read(user_word)


@router.get("/words", response_model=UserWordList)
def list_words(
    user: CurrentUser,
    db: DbSession,
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0,
    q: Annotated[str | None, Query(max_length=255)] = None,
) -> UserWordList:
    return service.list_words(db=db, user=user, limit=limit, offset=offset, q=q)


@router.get("/words/{user_word_id}", response_model=UserWordRead)
def get_word(user_word_id: UUID, user: CurrentUser, db: DbSession) -> UserWordRead:
    try:
        user_word = service.get_user_word(db, user, str(user_word_id))
    except UserWordNotFoundError as exc:
        raise _saved_word_not_found() from exc

    return service.user_word_read(user_word)


@router.patch("/words/{user_word_id}", response_model=UserWordRead)
def update_word(
    user_word_id: UUID,
    payload: UserWordUpdate,
    user: CurrentUser,
    db: DbSession,
) -> UserWordRead:
    try:
        user_word = service.update_word(db, user, str(user_word_id), payload)
    except UserWordNotFoundError as exc:
        raise _saved_word_not_found() from exc
    except InvalidDefinitionError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Definition does not belong to this word",
        ) from exc

    return service.user_word_read(user_word)


@router.delete("/words/{user_word_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_word(user_word_id: UUID, user: CurrentUser, db: DbSession) -> Response:
    try:
        service.delete_word(db, user, str(user_word_id))
    except UserWordNotFoundError as exc:
        raise _saved_word_not_found() from exc

    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post(
    "/words/{user_word_id}/notes",
    response_model=UserWordNoteRead,
    status_code=status.HTTP_201_CREATED,
)
def add_note(
    user_word_id: UUID,
    payload: UserWordNoteCreate,
    user: CurrentUser,
    db: DbSession,
) -> UserWordNoteRead:
    try:
        note = service.add_note(db, user, str(user_word_id), payload.note)
    except UserWordNotFoundError as exc:
        raise _saved_word_not_found() from exc

    return UserWordNoteRead(id=note.id, note=note.note, created_at=note.created_at)


@router.patch(
    "/words/{user_word_id}/notes/{note_id}",
    response_model=UserWordNoteRead,
    responses={204: {"description": "Blank note: the note was deleted"}},
)
def update_note(
    user_word_id: UUID,
    note_id: UUID,
    payload: UserWordNoteUpdate,
    user: CurrentUser,
    db: DbSession,
) -> UserWordNoteRead | Response:
    try:
        note = service.update_note(
            db, user, str(user_word_id), str(note_id), payload.note
        )
    except UserWordNotFoundError as exc:
        raise _saved_word_not_found() from exc
    except UserWordNoteNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Note not found",
        ) from exc

    if note is None:
        return Response(status_code=status.HTTP_204_NO_CONTENT)

    return UserWordNoteRead(id=note.id, note=note.note, created_at=note.created_at)


@router.delete(
    "/words/{user_word_id}/notes/{note_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_note(
    user_word_id: UUID,
    note_id: UUID,
    user: CurrentUser,
    db: DbSession,
) -> Response:
    try:
        service.delete_note(db, user, str(user_word_id), str(note_id))
    except UserWordNotFoundError as exc:
        raise _saved_word_not_found() from exc
    except UserWordNoteNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Note not found",
        ) from exc

    return Response(status_code=status.HTTP_204_NO_CONTENT)

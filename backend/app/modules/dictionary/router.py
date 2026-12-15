from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from backend.app.core.database import get_db
from backend.app.modules.auth.dependencies import get_optional_current_user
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
from backend.app.modules.dictionary.schemas import DictionaryLookupResponse
from backend.app.modules.dictionary.service import lookup_dictionary_entry
from backend.app.modules.glossary.service import find_user_word_id

router = APIRouter(prefix="/dictionary", tags=["dictionary"])

DbSession = Annotated[Session, Depends(get_db)]
OptionalUser = Annotated[User | None, Depends(get_optional_current_user)]

DictionaryProviderDep = Annotated[DictionaryProvider, Depends(get_dictionary_provider)]

FallbackDictionaryProviderDep = Annotated[
    DictionaryProvider | None,
    Depends(get_fallback_dictionary_provider),
]


@router.get("/lookup/{word}", response_model=DictionaryLookupResponse)
def lookup_word(
    word: str,
    response: Response,
    provider: DictionaryProviderDep,
    fallback_provider: FallbackDictionaryProviderDep,
    db: DbSession,
    user: OptionalUser,
) -> DictionaryLookupResponse:
    # The body depends on who is asking, so caches must key on the token and
    # must never store a signed-in user's response.
    response.headers["Vary"] = "Authorization"

    if user is not None:
        response.headers["Cache-Control"] = "private, no-store"

    try:
        entry = lookup_dictionary_entry(
            word=word,
            db=db,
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

    user_word_id = None

    if user is not None:
        user_word_id = find_user_word_id(db, user, entry.word)

    return DictionaryLookupResponse(
        **entry.model_dump(),
        user_word_id=user_word_id,
    )

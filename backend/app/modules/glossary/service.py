from sqlalchemy import Select, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from backend.app.modules.auth.models import User
from backend.app.modules.dictionary.models import Word, WordDefinition
from backend.app.modules.dictionary.providers.base import DictionaryProvider
from backend.app.modules.dictionary.service import (
    get_stored_word,
    lookup_dictionary_entry,
    normalize_word,
)
from backend.app.modules.glossary.exceptions import (
    InvalidDefinitionError,
    UserWordNoteNotFoundError,
    UserWordNotFoundError,
    WordAlreadySavedError,
)
from backend.app.modules.glossary.models import UserWord, UserWordNote
from backend.app.modules.glossary.schemas import (
    SavedDefinition,
    UserWordCreate,
    UserWordList,
    UserWordNoteRead,
    UserWordRead,
    UserWordUpdate,
    WordListRef,
)

LOAD_RELATED = (
    selectinload(UserWord.word).selectinload(Word.definitions),
    selectinload(UserWord.definition),
    selectinload(UserWord.notes),
    selectinload(UserWord.lists),
)


def user_word_read(user_word: UserWord) -> UserWordRead:
    definition = None

    if user_word.definition is not None:
        definition = SavedDefinition(
            id=user_word.definition.id,
            part_of_speech=user_word.definition.part_of_speech,
            definition=user_word.definition.definition,
        )

    short_definition = definition.definition if definition is not None else None

    if short_definition is None and user_word.word.definitions:
        first = min(user_word.word.definitions, key=lambda item: item.position)
        short_definition = first.definition

    return UserWordRead(
        id=user_word.id,
        word=user_word.word.text,
        definition=definition,
        short_definition=short_definition,
        context_sentence=user_word.context_sentence,
        learning_status=user_word.learning_status,
        saved_at=user_word.saved_at,
        last_reviewed_at=user_word.last_reviewed_at,
        next_review_at=user_word.next_review_at,
        notes=[
            UserWordNoteRead(id=note.id, note=note.note, created_at=note.created_at)
            for note in user_word.notes
        ],
        lists=[
            WordListRef(id=word_list.id, name=word_list.name)
            for word_list in sorted(
                user_word.lists, key=lambda item: (item.name.lower(), item.id)
            )
        ],
    )


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _check_definition(db: Session, word_id: str, definition_id: str) -> None:
    definition = db.get(WordDefinition, definition_id)

    if definition is None or definition.word_id != word_id:
        raise InvalidDefinitionError("Definition does not belong to this word")


def find_user_word_id(db: Session, user: User, word_text: str) -> str | None:
    """Return the id of the user's saved word for this dictionary word, if any."""
    return db.scalar(
        select(UserWord.id)
        .join(Word, UserWord.word_id == Word.id)
        .where(
            UserWord.user_id == user.id,
            Word.text == normalize_word(word_text),
            Word.language == "en",
        )
    )


def get_user_word(db: Session, user: User, user_word_id: str) -> UserWord:
    """Return the user's saved word. Another user's word counts as not found."""
    user_word = db.scalar(
        select(UserWord)
        .where(UserWord.id == user_word_id, UserWord.user_id == user.id)
        .options(*LOAD_RELATED)
    )

    if user_word is None:
        raise UserWordNotFoundError(user_word_id)

    return user_word


def save_word(
    db: Session,
    user: User,
    payload: UserWordCreate,
    provider: DictionaryProvider,
    fallback_provider: DictionaryProvider | None = None,
) -> UserWord:
    """Save a word for the user, creating the shared dictionary entry if needed.

    Raises WordNotFoundError / DictionaryProviderError from the dictionary lookup.
    """
    entry = lookup_dictionary_entry(
        word=payload.word,
        db=db,
        provider=provider,
        fallback_provider=fallback_provider,
    )

    word = get_stored_word(db, entry.word)

    if word is None:
        raise RuntimeError("Dictionary entry was not stored")

    already_saved = db.scalar(
        select(UserWord.id).where(
            UserWord.user_id == user.id,
            UserWord.word_id == word.id,
        )
    )

    if already_saved is not None:
        raise WordAlreadySavedError(word.text)

    definition_id = str(payload.definition_id) if payload.definition_id else None

    if definition_id is not None:
        _check_definition(db, word.id, definition_id)

    user_word = UserWord(
        user_id=user.id,
        word_id=word.id,
        definition_id=definition_id,
        context_sentence=payload.context_sentence,
        learning_status="new",
    )

    db.add(user_word)

    try:
        db.commit()
    except IntegrityError as exc:
        # Two saves of the same word at the same time: the unique constraint wins.
        db.rollback()
        raise WordAlreadySavedError(word.text) from exc

    return get_user_word(db, user, user_word.id)


def list_words(
    db: Session,
    user: User,
    limit: int,
    offset: int,
    q: str | None = None,
) -> UserWordList:
    """Return the user's saved words, newest first, with the total match count."""
    query: Select = (
        select(UserWord)
        .join(Word, UserWord.word_id == Word.id)
        .where(UserWord.user_id == user.id)
    )

    if q and q.strip():
        pattern = f"%{_escape_like(q.strip())}%"
        query = query.where(Word.text.ilike(pattern, escape="\\"))

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0

    items = db.scalars(
        query.order_by(UserWord.saved_at.desc(), UserWord.id.desc())
        .limit(limit)
        .offset(offset)
        .options(*LOAD_RELATED)
    ).all()

    return UserWordList(
        items=[user_word_read(user_word) for user_word in items],
        total=total,
    )


def update_word(
    db: Session,
    user: User,
    user_word_id: str,
    payload: UserWordUpdate,
) -> UserWord:
    user_word = get_user_word(db, user, user_word_id)
    fields = payload.model_fields_set

    if "definition_id" in fields:
        definition_id = str(payload.definition_id) if payload.definition_id else None

        if definition_id is not None:
            _check_definition(db, user_word.word_id, definition_id)

        user_word.definition_id = definition_id

    if "context_sentence" in fields:
        user_word.context_sentence = payload.context_sentence

    if "learning_status" in fields and payload.learning_status is not None:
        user_word.learning_status = payload.learning_status

    db.commit()

    return get_user_word(db, user, user_word_id)


def delete_word(db: Session, user: User, user_word_id: str) -> None:
    """Delete a saved word and its notes. The shared dictionary Word is kept."""
    user_word = get_user_word(db, user, user_word_id)

    db.delete(user_word)
    db.commit()


def add_note(db: Session, user: User, user_word_id: str, note: str) -> UserWordNote:
    user_word = get_user_word(db, user, user_word_id)

    user_word_note = UserWordNote(user_word_id=user_word.id, note=note)

    db.add(user_word_note)
    db.commit()
    db.refresh(user_word_note)

    return user_word_note


def _get_note(db: Session, user: User, user_word_id: str, note_id: str) -> UserWordNote:
    user_word = get_user_word(db, user, user_word_id)

    user_word_note = db.scalar(
        select(UserWordNote).where(
            UserWordNote.id == note_id,
            UserWordNote.user_word_id == user_word.id,
        )
    )

    if user_word_note is None:
        raise UserWordNoteNotFoundError(note_id)

    return user_word_note


def update_note(
    db: Session, user: User, user_word_id: str, note_id: str, note: str
) -> UserWordNote | None:
    """Change a note's text. Blank text deletes the note and returns None."""
    user_word_note = _get_note(db, user, user_word_id, note_id)

    if not note:
        db.delete(user_word_note)
        db.commit()
        return None

    user_word_note.note = note
    db.commit()
    db.refresh(user_word_note)

    return user_word_note


def delete_note(db: Session, user: User, user_word_id: str, note_id: str) -> None:
    user_word_note = _get_note(db, user, user_word_id, note_id)

    db.delete(user_word_note)
    db.commit()

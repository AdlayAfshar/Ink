from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from backend.app.modules.auth.models import User
from backend.app.modules.glossary.models import UserWord
from backend.app.modules.glossary.schemas import UserWordList
from backend.app.modules.glossary.service import (
    LOAD_RELATED,
    get_user_word,
    user_word_read,
)
from backend.app.modules.lists.exceptions import (
    WordListNameTakenError,
    WordListNotFoundError,
)
from backend.app.modules.lists.models import WordList, WordListItem
from backend.app.modules.lists.schemas import WordListRead


def _word_count(db: Session, list_id: str) -> int:
    return (
        db.scalar(
            select(func.count()).where(WordListItem.list_id == list_id),
        )
        or 0
    )


def _read(db: Session, word_list: WordList) -> WordListRead:
    return WordListRead(
        id=word_list.id,
        name=word_list.name,
        description=word_list.description,
        word_count=_word_count(db, word_list.id),
        created_at=word_list.created_at,
    )


def get_list(db: Session, user: User, list_id: str) -> WordList:
    """Return the user's list. Another user's list counts as not found."""
    word_list = db.scalar(
        select(WordList).where(WordList.id == list_id, WordList.user_id == user.id)
    )

    if word_list is None:
        raise WordListNotFoundError(list_id)

    return word_list


def _check_name_free(
    db: Session, user: User, name: str, except_id: str | None = None
) -> None:
    query = select(WordList.id).where(
        WordList.user_id == user.id,
        func.lower(WordList.name) == name.lower(),
    )

    if except_id is not None:
        query = query.where(WordList.id != except_id)

    if db.scalar(query) is not None:
        raise WordListNameTakenError(name)


def _commit_name(db: Session, name: str) -> None:
    try:
        db.commit()
    except IntegrityError as exc:
        # Two requests with the same name at once: the unique index wins.
        db.rollback()
        raise WordListNameTakenError(name) from exc


def list_lists(db: Session, user: User) -> list[WordListRead]:
    """Return the user's lists with their word counts, sorted by name."""
    rows = db.execute(
        select(
            WordList.id,
            WordList.name,
            WordList.description,
            WordList.created_at,
            func.count(WordListItem.user_word_id),
        )
        .outerjoin(WordListItem, WordListItem.list_id == WordList.id)
        .where(WordList.user_id == user.id)
        .group_by(WordList.id)
        .order_by(func.lower(WordList.name), WordList.name, WordList.id)
    ).all()

    return [
        WordListRead(
            id=list_id,
            name=name,
            description=description,
            word_count=count,
            created_at=created_at,
        )
        for list_id, name, description, created_at, count in rows
    ]


def create_list(
    db: Session, user: User, name: str, description: str | None = None
) -> WordListRead:
    _check_name_free(db, user, name)

    word_list = WordList(user_id=user.id, name=name, description=description)
    db.add(word_list)
    _commit_name(db, name)
    db.refresh(word_list)

    return _read(db, word_list)


_KEEP = object()


def update_list(
    db: Session,
    user: User,
    list_id: str,
    name: str,
    description: str | None | object = _KEEP,
) -> WordListRead:
    """Rename the list, and change its description unless it is left out."""
    word_list = get_list(db, user, list_id)
    _check_name_free(db, user, name, except_id=word_list.id)

    word_list.name = name
    if description is not _KEEP:
        word_list.description = description
    _commit_name(db, name)
    db.refresh(word_list)

    return _read(db, word_list)


def delete_list(db: Session, user: User, list_id: str) -> None:
    """Delete the list. Its saved words are kept; only the links go."""
    word_list = get_list(db, user, list_id)

    db.delete(word_list)
    db.commit()


def list_words(
    db: Session, user: User, list_id: str, limit: int, offset: int
) -> UserWordList:
    """Return the saved words in the list, most recently added first."""
    word_list = get_list(db, user, list_id)

    total = _word_count(db, word_list.id)

    items = db.scalars(
        select(UserWord)
        .join(WordListItem, WordListItem.user_word_id == UserWord.id)
        .where(WordListItem.list_id == word_list.id)
        .order_by(WordListItem.added_at.desc(), UserWord.id.desc())
        .limit(limit)
        .offset(offset)
        .options(*LOAD_RELATED)
    ).all()

    return UserWordList(
        items=[user_word_read(user_word) for user_word in items],
        total=total,
    )


def add_word(db: Session, user: User, list_id: str, user_word_id: str) -> None:
    """Add a saved word to the list. Adding it again changes nothing."""
    word_list = get_list(db, user, list_id)
    user_word = get_user_word(db, user, user_word_id)

    db.execute(
        insert(WordListItem)
        .values(list_id=word_list.id, user_word_id=user_word.id)
        .on_conflict_do_nothing()
    )
    db.commit()


def remove_word(db: Session, user: User, list_id: str, user_word_id: str) -> None:
    """Remove a saved word from the list. Removing it again changes nothing."""
    word_list = get_list(db, user, list_id)
    user_word = get_user_word(db, user, user_word_id)

    item = db.get(WordListItem, (word_list.id, user_word.id))

    if item is not None:
        db.delete(item)
        db.commit()

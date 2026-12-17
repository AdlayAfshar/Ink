from datetime import datetime

import sqlalchemy as sa
from sqlalchemy import DateTime, ForeignKey, Index, String, func
from sqlalchemy.dialects.postgresql import UUID as SQL_UUID
from sqlalchemy.orm import Mapped, mapped_column

from backend.app.core.database import Base


class WordList(Base):
    __tablename__ = "word_lists"

    id: Mapped[str] = mapped_column(
        SQL_UUID(as_uuid=False),
        primary_key=True,
        server_default=sa.text("gen_random_uuid()"),
    )
    user_id: Mapped[str] = mapped_column(
        SQL_UUID(as_uuid=False),
        ForeignKey("users.id"),
        nullable=False,
        index=True,
    )
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    description: Mapped[str | None] = mapped_column(String(280), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )


# List names are unique per user, ignoring case ("Verbs" and "verbs" clash).
Index(
    "uq_word_lists_user_id_lower_name",
    WordList.user_id,
    func.lower(WordList.name),
    unique=True,
)


class WordListItem(Base):
    """A saved word in a list. Both sides cascade in the database, so deleting
    a list or a saved word removes its rows here and nothing else."""

    __tablename__ = "word_list_items"

    list_id: Mapped[str] = mapped_column(
        SQL_UUID(as_uuid=False),
        ForeignKey("word_lists.id", ondelete="CASCADE"),
        primary_key=True,
    )
    user_word_id: Mapped[str] = mapped_column(
        SQL_UUID(as_uuid=False),
        ForeignKey("user_words.id", ondelete="CASCADE"),
        primary_key=True,
        index=True,
    )
    added_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
    )

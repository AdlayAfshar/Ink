from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator

LearningStatus = Literal["new", "learning", "known"]


def _strip_or_none(value: object) -> object:
    if isinstance(value, str):
        value = value.strip()
        return value or None

    return value


class UserWordCreate(BaseModel):
    word: str = Field(min_length=1, max_length=255)
    definition_id: UUID | None = None
    context_sentence: str | None = Field(default=None, max_length=2000)

    @field_validator("word")
    @classmethod
    def strip_word(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Word must not be blank")

        return value

    @field_validator("context_sentence", mode="before")
    @classmethod
    def strip_context_sentence(cls, value: object) -> object:
        return _strip_or_none(value)


class UserWordUpdate(BaseModel):
    """Only fields present in the request body are changed.

    `definition_id` and `context_sentence` can be cleared by sending null.
    """

    definition_id: UUID | None = None
    context_sentence: str | None = Field(default=None, max_length=2000)
    learning_status: LearningStatus | None = None

    @field_validator("context_sentence", mode="before")
    @classmethod
    def strip_context_sentence(cls, value: object) -> object:
        return _strip_or_none(value)

    @model_validator(mode="after")
    def learning_status_not_null(self) -> "UserWordUpdate":
        if "learning_status" in self.model_fields_set and self.learning_status is None:
            raise ValueError("learning_status cannot be null")

        return self


class UserWordNoteCreate(BaseModel):
    note: str = Field(min_length=1, max_length=2000)

    @field_validator("note")
    @classmethod
    def strip_note(cls, value: str) -> str:
        value = value.strip()

        if not value:
            raise ValueError("Note must not be blank")

        return value


class UserWordNoteUpdate(BaseModel):
    """New text for a note. Blank text (after trimming) deletes the note."""

    note: str = Field(max_length=2000)

    @field_validator("note")
    @classmethod
    def strip_note(cls, value: str) -> str:
        return value.strip()


class UserWordNoteRead(BaseModel):
    id: str
    note: str
    created_at: datetime


class SavedDefinition(BaseModel):
    id: str
    part_of_speech: str | None = None
    definition: str


class WordListRef(BaseModel):
    id: str
    name: str


class UserWordRead(BaseModel):
    id: str
    word: str
    definition: SavedDefinition | None = None
    # One line for lists: the chosen meaning, else the word's first meaning.
    short_definition: str | None = None
    context_sentence: str | None = None
    learning_status: LearningStatus
    saved_at: datetime
    last_reviewed_at: datetime | None = None
    next_review_at: datetime | None = None
    notes: list[UserWordNoteRead] = Field(default_factory=list)
    # The lists this word is in, sorted by name, for the word card's chips.
    lists: list[WordListRef] = Field(default_factory=list)


class UserWordList(BaseModel):
    items: list[UserWordRead]
    total: int

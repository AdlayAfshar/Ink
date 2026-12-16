from datetime import datetime

from pydantic import BaseModel, Field, field_validator


class WordListWrite(BaseModel):
    """Body of POST /lists and PATCH /lists/{list_id}.

    On PATCH, leaving out description keeps the current one; sending an
    empty string (or null) clears it."""

    name: str = Field(min_length=1, max_length=80)
    description: str | None = Field(default=None, max_length=280)

    @field_validator("name", mode="before")
    @classmethod
    def strip_name(cls, value: object) -> object:
        # Trim before the length check, so "  " is too short.
        return value.strip() if isinstance(value, str) else value

    @field_validator("description", mode="before")
    @classmethod
    def strip_description(cls, value: object) -> object:
        # Trim before the length check; a blank description is stored as NULL.
        if isinstance(value, str):
            return value.strip() or None
        return value


class WordListRead(BaseModel):
    id: str
    name: str
    description: str | None
    word_count: int
    created_at: datetime

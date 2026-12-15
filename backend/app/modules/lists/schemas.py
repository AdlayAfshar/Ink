from datetime import datetime

from pydantic import BaseModel, Field, field_validator


class WordListWrite(BaseModel):
    """Body of POST /lists and PATCH /lists/{list_id}."""

    name: str = Field(min_length=1, max_length=80)

    @field_validator("name", mode="before")
    @classmethod
    def strip_name(cls, value: object) -> object:
        # Trim before the length check, so "  " is too short.
        return value.strip() if isinstance(value, str) else value


class WordListRead(BaseModel):
    id: str
    name: str
    word_count: int
    created_at: datetime

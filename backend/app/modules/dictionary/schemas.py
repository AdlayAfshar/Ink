from urllib.parse import urlparse

from pydantic import BaseModel, Field, field_validator


class DictionaryDefinition(BaseModel):
    id: str | None = None
    part_of_speech: str | None = None
    definition: str
    example: str | None = None
    synonyms: list[str] = Field(default_factory=list)
    antonyms: list[str] = Field(default_factory=list)


class DictionaryEntry(BaseModel):
    word: str
    phonetic: str | None = None
    audio_url: str | None = None
    definitions: list[DictionaryDefinition] = Field(default_factory=list)

    @field_validator("audio_url", mode="before")
    @classmethod
    def drop_unusable_audio_url(cls, value: object) -> object:
        """Keep only absolute http(s) URLs; empty or relative values become None."""
        if value is None:
            return None

        if not isinstance(value, str):
            return value

        value = value.strip()
        parsed = urlparse(value)

        if parsed.scheme not in ("http", "https") or not parsed.netloc:
            return None

        return value


class DictionaryLookupResponse(DictionaryEntry):
    """A dictionary entry plus the current user's saved state for the word.

    `user_word_id` is the id of the caller's saved glossary word, or None when
    the caller is anonymous or has not saved this word.
    """

    user_word_id: str | None = None

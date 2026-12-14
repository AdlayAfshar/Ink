class GlossaryError(Exception):
    """Base exception for the glossary module."""


class UserWordNotFoundError(GlossaryError):
    """The saved word does not exist or belongs to another user."""


class UserWordNoteNotFoundError(GlossaryError):
    """The note does not exist or belongs to another user's saved word."""


class WordAlreadySavedError(GlossaryError):
    """The user has already saved this word."""


class InvalidDefinitionError(GlossaryError):
    """The definition does not belong to the saved word."""

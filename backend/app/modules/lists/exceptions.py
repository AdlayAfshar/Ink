class ListsError(Exception):
    """Base exception for the lists module."""


class WordListNotFoundError(ListsError):
    """The list does not exist or belongs to another user."""


class WordListNameTakenError(ListsError):
    """The user already has a list with this name (case-insensitive)."""

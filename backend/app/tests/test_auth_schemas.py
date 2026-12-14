import pytest
from pydantic import ValidationError

from backend.app.modules.auth.schemas import Token, UserCreate, UserRead


def test_user_create_accepts_valid_data():
    user = UserCreate(email="user@example.com", password="valid-password")

    assert user.email == "user@example.com"
    assert user.password == "valid-password"


def test_user_create_rejects_invalid_email():
    with pytest.raises(ValidationError):
        UserCreate(email="not-an-email", password="valid-password")


def test_user_create_rejects_short_password():
    with pytest.raises(ValidationError):
        UserCreate(email="user@example.com", password="short")


def test_user_create_accepts_password_of_72_bytes():
    user = UserCreate(email="user@example.com", password="a" * 72)

    assert user.password == "a" * 72


def test_user_create_rejects_password_over_72_bytes():
    with pytest.raises(ValidationError):
        UserCreate(email="user@example.com", password="a" * 73)


def test_user_create_counts_password_bytes_not_characters():
    # 25 characters, but 75 bytes in UTF-8.
    with pytest.raises(ValidationError):
        UserCreate(email="user@example.com", password="€" * 25)


def test_user_read_excludes_hashed_password():
    user = UserRead(id="7fd9281d-9d90-45b4-afbc-72d4ae6de819", email="user@example.com")

    data = user.model_dump()

    assert data == {
        "id": "7fd9281d-9d90-45b4-afbc-72d4ae6de819",
        "email": "user@example.com",
    }
    assert "hashed_password" not in data


def test_token_has_default_bearer_type():
    token = Token(access_token="fake-token")

    assert token.access_token == "fake-token"
    assert token.token_type == "bearer"

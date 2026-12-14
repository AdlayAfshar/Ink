from backend.app.modules.auth.security import hash_password, verify_password


def test_hash_password_does_not_return_plaintext():
    password = "correct horse battery staple"
    hashed = hash_password(password)

    assert hashed != password


def test_verify_password_accepts_correct_password():
    password = "secret-password"
    hashed = hash_password(password)

    assert verify_password(password, hashed) is True


def test_verify_password_rejects_wrong_password():
    password = "secret-password"
    hashed = hash_password(password)

    assert verify_password("wrong-password", hashed) is False


def test_verify_password_accepts_hash_created_by_passlib():
    # Created by passlib's CryptContext(schemes=["bcrypt"]) before it was removed,
    # so passwords stored by earlier versions still work.
    passlib_hash = "$2b$12$oCqa9fW1RdxhZT7M8D1.y.aYGM66In5GY4DKMj36u.bPCWZc68DmW"

    assert verify_password("legacy-password", passlib_hash) is True
    assert verify_password("wrong-password", passlib_hash) is False


def test_verify_password_rejects_password_over_72_bytes():
    hashed = hash_password("secret-password")

    assert verify_password("a" * 73, hashed) is False

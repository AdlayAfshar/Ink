from backend.app.modules.auth.security import hash_password, verify_password

# Hash of "secret-password" produced by passlib's bcrypt backend before it was
# removed, so existing users keep being able to log in.
LEGACY_PASSLIB_HASH = "$2b$12$O8fE42cHCsB6NcTLSLLPj.JsD0rq8O07IewZx8agdDsPQrxE5j7Je"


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


def test_hash_password_uses_bcrypt_2b_format():
    assert hash_password("secret-password").startswith("$2b$")


def test_verify_password_accepts_legacy_passlib_hash():
    assert verify_password("secret-password", LEGACY_PASSLIB_HASH) is True
    assert verify_password("wrong-password", LEGACY_PASSLIB_HASH) is False


def test_verify_password_rejects_password_over_72_bytes():
    hashed = hash_password("a" * 72)

    assert verify_password("a" * 73, hashed) is False


def test_verify_password_rejects_malformed_hash():
    assert verify_password("secret-password", "not-a-bcrypt-hash") is False

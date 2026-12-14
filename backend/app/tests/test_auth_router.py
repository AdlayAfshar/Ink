from collections.abc import Callable

from fastapi.testclient import TestClient


def test_register_and_login_round_trip(
    client: TestClient,
    make_test_email: Callable[[str], str],
    register_test_user: Callable[[str, str], dict],
    login_test_user: Callable[[str, str], str],
):
    email = make_test_email("roundtrip")

    register_test_user(email, "strong-password")
    token = login_test_user(email, "strong-password")

    assert token


def test_login_rejects_wrong_password(
    client: TestClient,
    make_test_email: Callable[[str], str],
    register_test_user: Callable[[str, str], dict],
):
    email = make_test_email("wrongpw")
    register_test_user(email, "strong-password")

    response = client.post(
        "/auth/login",
        data={"username": email, "password": "wrong-password"},
    )

    assert response.status_code == 401


def test_register_rejects_password_over_72_bytes(
    client: TestClient,
    make_test_email: Callable[[str], str],
):
    response = client.post(
        "/auth/register",
        json={"email": make_test_email("longpw"), "password": "a" * 100},
    )

    assert response.status_code == 422


def test_login_with_password_over_72_bytes_returns_401_not_500(
    client: TestClient,
    make_test_email: Callable[[str], str],
    register_test_user: Callable[[str, str], dict],
):
    email = make_test_email("longlogin")
    register_test_user(email, "strong-password")

    response = client.post(
        "/auth/login",
        data={"username": email, "password": "a" * 100},
    )

    assert response.status_code == 401

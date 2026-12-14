from collections.abc import Callable

from fastapi.testclient import TestClient


def test_register_returns_422_for_password_over_72_bytes(
    client: TestClient,
    make_test_email: Callable[[str], str],
):
    response = client.post(
        "/auth/register",
        json={"email": make_test_email("long-password"), "password": "a" * 73},
    )

    assert response.status_code == 422


def test_login_returns_401_for_password_over_72_bytes(
    client: TestClient,
    make_test_email: Callable[[str], str],
    register_test_user: Callable[[str, str], dict],
):
    email = make_test_email("long-login")
    register_test_user(email, "strong-password")

    response = client.post(
        "/auth/login",
        data={"username": email, "password": "a" * 73},
    )

    assert response.status_code == 401
    assert response.json() == {"detail": "Invalid credentials"}


def test_register_then_login_returns_token(
    client: TestClient,
    make_test_email: Callable[[str], str],
    register_test_user: Callable[[str, str], dict],
    login_test_user: Callable[[str, str], str],
):
    email = make_test_email("register-login")
    register_test_user(email, "strong-password")

    token = login_test_user(email, "strong-password")

    assert token

from collections.abc import Callable, Generator
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from backend.app.main import app
from backend.app.modules.dictionary.dependencies import (
    get_dictionary_provider,
    get_fallback_dictionary_provider,
)
from backend.app.modules.dictionary.models import Word, WordDefinition
from backend.app.modules.dictionary.providers.fake import FakeDictionaryProvider
from backend.app.modules.glossary.models import UserWordNote

AuthHeaders = dict[str, str]


@pytest.fixture(autouse=True)
def fake_dictionary(client: TestClient) -> Generator[None, None, None]:
    app.dependency_overrides[get_dictionary_provider] = lambda: FakeDictionaryProvider()
    app.dependency_overrides[get_fallback_dictionary_provider] = lambda: None
    yield


@pytest.fixture
def make_user_headers(
    make_test_email: Callable[[str], str],
    register_test_user: Callable[[str], dict],
    login_test_user: Callable[[str], str],
) -> Callable[[], AuthHeaders]:
    def _make_user_headers() -> AuthHeaders:
        email = make_test_email("glossary")
        register_test_user(email)
        token = login_test_user(email)
        return {"Authorization": f"Bearer {token}"}

    return _make_user_headers


@pytest.fixture
def headers(make_user_headers: Callable[[], AuthHeaders]) -> AuthHeaders:
    return make_user_headers()


@pytest.fixture
def other_headers(make_user_headers: Callable[[], AuthHeaders]) -> AuthHeaders:
    return make_user_headers()


def save(client: TestClient, headers: AuthHeaders, word: str = "apple", **body):
    return client.post("/glossary/words", json={"word": word, **body}, headers=headers)


def definition_id_for(client: TestClient, word: str) -> str:
    response = client.get(f"/dictionary/lookup/{word}")
    assert response.status_code == 200
    return response.json()["definitions"][0]["id"]


# --- dictionary lookup returns definition ids ---


def test_lookup_returns_definition_ids(client: TestClient, db: Session):
    definition_id = definition_id_for(client, "apple")

    assert db.get(WordDefinition, definition_id) is not None


# --- POST /glossary/words ---


def test_save_word(client: TestClient, headers: AuthHeaders):
    definition_id = definition_id_for(client, "apple")

    response = save(
        client,
        headers,
        "  Apple ",
        definition_id=definition_id,
        context_sentence="An apple a day.",
    )

    assert response.status_code == 201
    body = response.json()
    assert body["word"] == "apple"
    assert body["definition"]["id"] == definition_id
    assert body["context_sentence"] == "An apple a day."
    assert body["learning_status"] == "new"
    assert body["notes"] == []


def test_save_word_creates_shared_word(client: TestClient, headers, db: Session):
    response = save(client, headers, "banana")

    assert response.status_code == 201
    assert db.scalar(select(Word).where(Word.text == "banana")) is not None


def test_save_word_requires_auth(client: TestClient):
    assert save(client, {}).status_code == 401


def test_save_word_twice_returns_409(client: TestClient, headers: AuthHeaders):
    assert save(client, headers).status_code == 201

    response = save(client, headers, "APPLE")

    assert response.status_code == 409


def test_two_users_can_save_the_same_word(client, headers, other_headers):
    assert save(client, headers).status_code == 201
    assert save(client, other_headers).status_code == 201


def test_save_word_with_other_words_definition_returns_422(client, headers):
    other_definition_id = definition_id_for(client, "pear")

    response = save(client, headers, "apple", definition_id=other_definition_id)

    assert response.status_code == 422


def test_save_word_with_unknown_definition_returns_422(client, headers):
    response = save(client, headers, "apple", definition_id=str(uuid4()))

    assert response.status_code == 422


def test_save_unknown_word_returns_404(client: TestClient, headers: AuthHeaders):
    assert save(client, headers, "missing").status_code == 404


# --- GET /glossary/words ---


def test_list_words_newest_first(client: TestClient, headers: AuthHeaders):
    for word in ["alpha", "beta", "gamma"]:
        assert save(client, headers, word).status_code == 201

    response = client.get("/glossary/words", headers=headers)

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 3
    assert [item["word"] for item in body["items"]] == ["gamma", "beta", "alpha"]


def test_list_words_pagination(client: TestClient, headers: AuthHeaders):
    for word in ["alpha", "beta", "gamma", "delta"]:
        assert save(client, headers, word).status_code == 201

    first = client.get("/glossary/words?limit=2&offset=0", headers=headers).json()
    second = client.get("/glossary/words?limit=2&offset=2", headers=headers).json()

    assert first["total"] == second["total"] == 4
    assert [item["word"] for item in first["items"]] == ["delta", "gamma"]
    assert [item["word"] for item in second["items"]] == ["beta", "alpha"]


def test_list_words_rejects_bad_limit(client: TestClient, headers: AuthHeaders):
    assert client.get("/glossary/words?limit=0", headers=headers).status_code == 422
    assert client.get("/glossary/words?limit=101", headers=headers).status_code == 422


def test_list_words_filters_by_q(client: TestClient, headers: AuthHeaders):
    for word in ["apple", "pineapple", "banana"]:
        assert save(client, headers, word).status_code == 201

    body = client.get("/glossary/words?q=APPLE", headers=headers).json()

    assert body["total"] == 2
    assert {item["word"] for item in body["items"]} == {"apple", "pineapple"}


def test_list_words_q_treats_wildcards_literally(client, headers):
    assert save(client, headers, "apple").status_code == 201

    body = client.get("/glossary/words?q=%25", headers=headers).json()

    assert body["total"] == 0


def test_list_words_only_shows_own_words(client, headers, other_headers):
    assert save(client, other_headers, "secret").status_code == 201

    body = client.get("/glossary/words", headers=headers).json()

    assert body == {"items": [], "total": 0}


def test_list_words_requires_auth(client: TestClient):
    assert client.get("/glossary/words").status_code == 401


# --- GET /glossary/words/{id} ---


def test_get_word(client: TestClient, headers: AuthHeaders):
    user_word_id = save(client, headers, context_sentence="Hi.").json()["id"]
    client.post(
        f"/glossary/words/{user_word_id}/notes",
        json={"note": "Remember this"},
        headers=headers,
    )

    response = client.get(f"/glossary/words/{user_word_id}", headers=headers)

    assert response.status_code == 200
    body = response.json()
    assert body["word"] == "apple"
    assert body["context_sentence"] == "Hi."
    assert [note["note"] for note in body["notes"]] == ["Remember this"]


def test_get_word_requires_auth(client: TestClient, headers: AuthHeaders):
    user_word_id = save(client, headers).json()["id"]

    assert client.get(f"/glossary/words/{user_word_id}").status_code == 401


def test_get_other_users_word_returns_404(client, headers, other_headers):
    user_word_id = save(client, headers).json()["id"]

    response = client.get(f"/glossary/words/{user_word_id}", headers=other_headers)

    assert response.status_code == 404


def test_get_unknown_word_returns_404(client: TestClient, headers: AuthHeaders):
    response = client.get(f"/glossary/words/{uuid4()}", headers=headers)

    assert response.status_code == 404


def test_get_word_with_malformed_id_returns_422(client, headers):
    assert client.get("/glossary/words/not-a-uuid", headers=headers).status_code == 422


# --- PATCH /glossary/words/{id} ---


def test_update_word(client: TestClient, headers: AuthHeaders):
    definition_id = definition_id_for(client, "apple")
    user_word_id = save(client, headers).json()["id"]

    response = client.patch(
        f"/glossary/words/{user_word_id}",
        json={
            "definition_id": definition_id,
            "context_sentence": "New context.",
            "learning_status": "learning",
        },
        headers=headers,
    )

    assert response.status_code == 200
    body = response.json()
    assert body["definition"]["id"] == definition_id
    assert body["context_sentence"] == "New context."
    assert body["learning_status"] == "learning"


def test_update_word_only_changes_sent_fields(client, headers):
    user_word_id = save(client, headers, context_sentence="Keep me.").json()["id"]

    response = client.patch(
        f"/glossary/words/{user_word_id}",
        json={"learning_status": "known"},
        headers=headers,
    )

    assert response.json()["context_sentence"] == "Keep me."
    assert response.json()["learning_status"] == "known"


def test_update_word_null_clears_definition(client, headers):
    definition_id = definition_id_for(client, "apple")
    user_word_id = save(client, headers, definition_id=definition_id).json()["id"]

    response = client.patch(
        f"/glossary/words/{user_word_id}",
        json={"definition_id": None},
        headers=headers,
    )

    assert response.status_code == 200
    assert response.json()["definition"] is None


def test_update_word_rejects_bad_status(client, headers):
    user_word_id = save(client, headers).json()["id"]

    for status_value in ["mastered", None]:
        response = client.patch(
            f"/glossary/words/{user_word_id}",
            json={"learning_status": status_value},
            headers=headers,
        )
        assert response.status_code == 422


def test_update_word_with_other_words_definition_returns_422(client, headers):
    other_definition_id = definition_id_for(client, "pear")
    user_word_id = save(client, headers).json()["id"]

    response = client.patch(
        f"/glossary/words/{user_word_id}",
        json={"definition_id": other_definition_id},
        headers=headers,
    )

    assert response.status_code == 422


def test_update_word_requires_auth(client: TestClient, headers: AuthHeaders):
    user_word_id = save(client, headers).json()["id"]

    response = client.patch(
        f"/glossary/words/{user_word_id}", json={"learning_status": "known"}
    )

    assert response.status_code == 401


def test_update_other_users_word_returns_404(client, headers, other_headers):
    user_word_id = save(client, headers).json()["id"]

    response = client.patch(
        f"/glossary/words/{user_word_id}",
        json={"learning_status": "known"},
        headers=other_headers,
    )

    assert response.status_code == 404


# --- DELETE /glossary/words/{id} ---


def test_delete_word_keeps_shared_dictionary_entry(client, headers, db: Session):
    user_word_id = save(client, headers).json()["id"]
    client.post(
        f"/glossary/words/{user_word_id}/notes",
        json={"note": "A note"},
        headers=headers,
    )

    response = client.delete(f"/glossary/words/{user_word_id}", headers=headers)

    assert response.status_code == 204
    get_response = client.get(f"/glossary/words/{user_word_id}", headers=headers)
    assert get_response.status_code == 404
    assert db.scalar(select(func.count()).select_from(UserWordNote)) == 0

    word = db.scalar(select(Word).where(Word.text == "apple"))
    assert word is not None
    assert db.scalar(select(func.count()).where(WordDefinition.word_id == word.id)) == 1


def test_delete_word_requires_auth(client: TestClient, headers: AuthHeaders):
    user_word_id = save(client, headers).json()["id"]

    assert client.delete(f"/glossary/words/{user_word_id}").status_code == 401


def test_delete_other_users_word_returns_404(client, headers, other_headers):
    user_word_id = save(client, headers).json()["id"]

    response = client.delete(f"/glossary/words/{user_word_id}", headers=other_headers)

    assert response.status_code == 404
    still_there = client.get(f"/glossary/words/{user_word_id}", headers=headers)
    assert still_there.status_code == 200


# --- POST /glossary/words/{id}/notes ---


def test_add_note(client: TestClient, headers: AuthHeaders):
    user_word_id = save(client, headers).json()["id"]

    response = client.post(
        f"/glossary/words/{user_word_id}/notes",
        json={"note": "  Sounds like 'ap-ul'.  "},
        headers=headers,
    )

    assert response.status_code == 201
    assert response.json()["note"] == "Sounds like 'ap-ul'."


@pytest.mark.parametrize("note", ["", "   ", "x" * 2001])
def test_add_note_rejects_bad_length(client, headers, note: str):
    user_word_id = save(client, headers).json()["id"]

    response = client.post(
        f"/glossary/words/{user_word_id}/notes",
        json={"note": note},
        headers=headers,
    )

    assert response.status_code == 422


def test_add_note_requires_auth(client: TestClient, headers: AuthHeaders):
    user_word_id = save(client, headers).json()["id"]

    response = client.post(f"/glossary/words/{user_word_id}/notes", json={"note": "x"})

    assert response.status_code == 401


def test_add_note_to_other_users_word_returns_404(client, headers, other_headers):
    user_word_id = save(client, headers).json()["id"]

    response = client.post(
        f"/glossary/words/{user_word_id}/notes",
        json={"note": "Not mine"},
        headers=other_headers,
    )

    assert response.status_code == 404


# --- DELETE /glossary/words/{id}/notes/{note_id} ---


def add_note(client: TestClient, headers: AuthHeaders) -> tuple[str, str]:
    user_word_id = save(client, headers).json()["id"]
    note_id = client.post(
        f"/glossary/words/{user_word_id}/notes",
        json={"note": "A note"},
        headers=headers,
    ).json()["id"]
    return user_word_id, note_id


def test_delete_note(client: TestClient, headers: AuthHeaders):
    user_word_id, note_id = add_note(client, headers)

    response = client.delete(
        f"/glossary/words/{user_word_id}/notes/{note_id}", headers=headers
    )

    assert response.status_code == 204
    body = client.get(f"/glossary/words/{user_word_id}", headers=headers).json()
    assert body["notes"] == []


def test_delete_note_requires_auth(client: TestClient, headers: AuthHeaders):
    user_word_id, note_id = add_note(client, headers)

    response = client.delete(f"/glossary/words/{user_word_id}/notes/{note_id}")

    assert response.status_code == 401


def test_delete_other_users_note_returns_404(client, headers, other_headers):
    user_word_id, note_id = add_note(client, headers)

    response = client.delete(
        f"/glossary/words/{user_word_id}/notes/{note_id}", headers=other_headers
    )

    assert response.status_code == 404


def test_delete_note_through_another_saved_word_returns_404(client, headers):
    _, note_id = add_note(client, headers)
    other_word_id = save(client, headers, "pear").json()["id"]

    response = client.delete(
        f"/glossary/words/{other_word_id}/notes/{note_id}", headers=headers
    )

    assert response.status_code == 404

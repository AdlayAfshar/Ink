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
from backend.app.modules.dictionary.providers.fake import FakeDictionaryProvider
from backend.app.modules.lists.models import WordListItem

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
        email = make_test_email("lists")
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


def create_list(client: TestClient, headers: AuthHeaders, name: str = "Verbs") -> str:
    response = client.post("/lists", json={"name": name}, headers=headers)
    assert response.status_code == 201
    return response.json()["id"]


def save_word(client: TestClient, headers: AuthHeaders, word: str = "apple") -> str:
    response = client.post("/glossary/words", json={"word": word}, headers=headers)
    assert response.status_code == 201
    return response.json()["id"]


def add(client: TestClient, headers: AuthHeaders, list_id: str, user_word_id: str):
    return client.put(f"/lists/{list_id}/words/{user_word_id}", headers=headers)


def remove(client: TestClient, headers: AuthHeaders, list_id: str, user_word_id: str):
    return client.delete(f"/lists/{list_id}/words/{user_word_id}", headers=headers)


# --- POST /lists ---


def test_create_list(client: TestClient, headers: AuthHeaders):
    response = client.post("/lists", json={"name": "  Travel  "}, headers=headers)

    assert response.status_code == 201
    body = response.json()
    assert body["name"] == "Travel"
    assert body["word_count"] == 0
    assert body["id"]
    assert body["created_at"]


@pytest.mark.parametrize("name", ["", "   ", "x" * 81])
def test_create_list_rejects_bad_name(client, headers, name: str):
    response = client.post("/lists", json={"name": name}, headers=headers)

    assert response.status_code == 422


def test_create_list_accepts_80_chars_after_trim(client, headers):
    response = client.post("/lists", json={"name": f" {'x' * 80} "}, headers=headers)

    assert response.status_code == 201


def test_create_list_duplicate_name_returns_409(client, headers):
    create_list(client, headers, "Verbs")

    response = client.post("/lists", json={"name": " verbs "}, headers=headers)

    assert response.status_code == 409


def test_two_users_can_use_the_same_list_name(client, headers, other_headers):
    create_list(client, headers, "Verbs")

    response = client.post("/lists", json={"name": "Verbs"}, headers=other_headers)

    assert response.status_code == 201


def test_create_list_requires_auth(client: TestClient):
    assert client.post("/lists", json={"name": "Verbs"}).status_code == 401


# --- GET /lists ---


def test_get_lists_sorted_by_name_with_counts(client, headers):
    travel = create_list(client, headers, "travel")
    create_list(client, headers, "Business")
    create_list(client, headers, "Verbs")
    assert (
        add(client, headers, travel, save_word(client, headers, "apple")).status_code
        == 204
    )
    assert (
        add(client, headers, travel, save_word(client, headers, "banana")).status_code
        == 204
    )

    response = client.get("/lists", headers=headers)

    assert response.status_code == 200
    body = response.json()
    assert [item["name"] for item in body] == ["Business", "travel", "Verbs"]
    assert [item["word_count"] for item in body] == [0, 2, 0]


def test_get_lists_only_shows_own_lists(client, headers, other_headers):
    create_list(client, other_headers, "Theirs")

    response = client.get("/lists", headers=headers)

    assert response.status_code == 200
    assert response.json() == []


def test_get_lists_requires_auth(client: TestClient):
    assert client.get("/lists").status_code == 401


# --- PATCH /lists/{list_id} ---


def test_rename_list(client: TestClient, headers: AuthHeaders):
    list_id = create_list(client, headers, "Verbs")

    response = client.patch(
        f"/lists/{list_id}", json={"name": " Phrasal verbs "}, headers=headers
    )

    assert response.status_code == 200
    assert response.json()["name"] == "Phrasal verbs"


def test_rename_list_can_change_case_of_own_name(client, headers):
    list_id = create_list(client, headers, "verbs")

    response = client.patch(
        f"/lists/{list_id}", json={"name": "Verbs"}, headers=headers
    )

    assert response.status_code == 200
    assert response.json()["name"] == "Verbs"


def test_rename_list_to_taken_name_returns_409(client, headers):
    create_list(client, headers, "Verbs")
    list_id = create_list(client, headers, "Nouns")

    response = client.patch(
        f"/lists/{list_id}", json={"name": "VERBS"}, headers=headers
    )

    assert response.status_code == 409


def test_rename_list_rejects_blank_name(client, headers):
    list_id = create_list(client, headers)

    response = client.patch(f"/lists/{list_id}", json={"name": "  "}, headers=headers)

    assert response.status_code == 422


def test_rename_other_users_list_returns_404(client, headers, other_headers):
    list_id = create_list(client, other_headers)

    response = client.patch(f"/lists/{list_id}", json={"name": "Mine"}, headers=headers)

    assert response.status_code == 404


def test_rename_list_requires_auth(client: TestClient, headers: AuthHeaders):
    list_id = create_list(client, headers)

    assert client.patch(f"/lists/{list_id}", json={"name": "X"}).status_code == 401


# --- description ---


def test_create_list_without_description_has_none(client, headers):
    response = client.post("/lists", json={"name": "Verbs"}, headers=headers)

    assert response.status_code == 201
    assert response.json()["description"] is None


def test_create_list_with_description(client, headers):
    response = client.post(
        "/lists",
        json={"name": "Essay", "description": "  Essay and argument vocabulary  "},
        headers=headers,
    )

    assert response.status_code == 201
    assert response.json()["description"] == "Essay and argument vocabulary"
    lists = client.get("/lists", headers=headers).json()
    assert lists[0]["description"] == "Essay and argument vocabulary"


@pytest.mark.parametrize("description", ["", "   "])
def test_create_list_blank_description_is_stored_as_null(client, headers, description):
    response = client.post(
        "/lists", json={"name": "Verbs", "description": description}, headers=headers
    )

    assert response.status_code == 201
    assert response.json()["description"] is None


def test_description_length_limit(client, headers):
    ok = client.post(
        "/lists", json={"name": "A", "description": "x" * 280}, headers=headers
    )
    too_long = client.post(
        "/lists", json={"name": "B", "description": "x" * 281}, headers=headers
    )

    assert ok.status_code == 201
    assert too_long.status_code == 422


def test_update_list_sets_and_clears_description(client, headers):
    list_id = create_list(client, headers, "Verbs")

    set_response = client.patch(
        f"/lists/{list_id}",
        json={"name": "Verbs", "description": "Irregular ones"},
        headers=headers,
    )
    clear_response = client.patch(
        f"/lists/{list_id}", json={"name": "Verbs", "description": ""}, headers=headers
    )

    assert set_response.status_code == 200
    assert set_response.json()["description"] == "Irregular ones"
    assert clear_response.status_code == 200
    assert clear_response.json()["description"] is None


def test_rename_without_description_keeps_it(client, headers):
    response = client.post(
        "/lists", json={"name": "Verbs", "description": "Irregular"}, headers=headers
    )
    list_id = response.json()["id"]

    response = client.patch(
        f"/lists/{list_id}", json={"name": "Old verbs"}, headers=headers
    )

    assert response.status_code == 200
    assert response.json()["description"] == "Irregular"


def test_update_list_rejects_long_description(client, headers):
    list_id = create_list(client, headers)

    response = client.patch(
        f"/lists/{list_id}",
        json={"name": "Verbs", "description": "x" * 281},
        headers=headers,
    )

    assert response.status_code == 422


# --- DELETE /lists/{list_id} ---


def test_delete_list_keeps_saved_words(client, headers, db: Session):
    list_id = create_list(client, headers)
    user_word_id = save_word(client, headers)
    add(client, headers, list_id, user_word_id)

    response = client.delete(f"/lists/{list_id}", headers=headers)

    assert response.status_code == 204
    assert client.get("/lists", headers=headers).json() == []
    word = client.get(f"/glossary/words/{user_word_id}", headers=headers)
    assert word.status_code == 200
    assert word.json()["lists"] == []
    assert db.scalar(select(func.count()).select_from(WordListItem)) == 0


def test_delete_unknown_list_returns_404(client, headers):
    assert client.delete(f"/lists/{uuid4()}", headers=headers).status_code == 404


def test_delete_other_users_list_returns_404(client, headers, other_headers):
    list_id = create_list(client, other_headers)

    assert client.delete(f"/lists/{list_id}", headers=headers).status_code == 404
    assert len(client.get("/lists", headers=other_headers).json()) == 1


def test_delete_list_requires_auth(client: TestClient, headers: AuthHeaders):
    list_id = create_list(client, headers)

    assert client.delete(f"/lists/{list_id}").status_code == 401


def test_list_route_with_malformed_id_returns_422(client, headers):
    assert client.delete("/lists/not-a-uuid", headers=headers).status_code == 422


# --- PUT / DELETE /lists/{list_id}/words/{user_word_id} ---


def test_add_word_is_idempotent(client, headers):
    list_id = create_list(client, headers)
    user_word_id = save_word(client, headers)

    assert add(client, headers, list_id, user_word_id).status_code == 204
    assert add(client, headers, list_id, user_word_id).status_code == 204

    assert client.get("/lists", headers=headers).json()[0]["word_count"] == 1


def test_remove_word_is_idempotent(client, headers):
    list_id = create_list(client, headers)
    user_word_id = save_word(client, headers)
    add(client, headers, list_id, user_word_id)

    assert remove(client, headers, list_id, user_word_id).status_code == 204
    assert remove(client, headers, list_id, user_word_id).status_code == 204

    assert client.get("/lists", headers=headers).json()[0]["word_count"] == 0


def test_add_word_to_other_users_list_returns_404(client, headers, other_headers):
    list_id = create_list(client, other_headers)
    user_word_id = save_word(client, headers)

    response = add(client, headers, list_id, user_word_id)

    assert response.status_code == 404
    assert response.json()["detail"] == "List not found"


def test_add_other_users_word_returns_404(client, headers, other_headers):
    list_id = create_list(client, headers)
    user_word_id = save_word(client, other_headers)

    response = add(client, headers, list_id, user_word_id)

    assert response.status_code == 404
    assert response.json()["detail"] == "Saved word not found"


def test_remove_word_from_other_users_list_returns_404(client, headers, other_headers):
    list_id = create_list(client, other_headers)
    user_word_id = save_word(client, other_headers)
    add(client, other_headers, list_id, user_word_id)

    assert remove(client, headers, list_id, user_word_id).status_code == 404
    assert client.get("/lists", headers=other_headers).json()[0]["word_count"] == 1


def test_add_and_remove_word_require_auth(client, headers):
    list_id = create_list(client, headers)
    user_word_id = save_word(client, headers)

    assert add(client, {}, list_id, user_word_id).status_code == 401
    assert remove(client, {}, list_id, user_word_id).status_code == 401


def test_deleting_saved_word_removes_it_from_lists(client, headers, db: Session):
    first = create_list(client, headers, "First")
    second = create_list(client, headers, "Second")
    user_word_id = save_word(client, headers)
    add(client, headers, first, user_word_id)
    add(client, headers, second, user_word_id)

    response = client.delete(f"/glossary/words/{user_word_id}", headers=headers)

    assert response.status_code == 204
    assert [
        item["word_count"] for item in client.get("/lists", headers=headers).json()
    ] == [0, 0]
    assert db.scalar(select(func.count()).select_from(WordListItem)) == 0


# --- GET /lists/{list_id}/words ---


def test_list_words_newest_added_first(client, headers):
    list_id = create_list(client, headers)
    apple = save_word(client, headers, "apple")
    banana = save_word(client, headers, "banana")
    save_word(client, headers, "cherry")  # saved, but not in the list
    add(client, headers, list_id, banana)
    add(client, headers, list_id, apple)

    response = client.get(f"/lists/{list_id}/words", headers=headers)

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 2
    assert [item["word"] for item in body["items"]] == ["apple", "banana"]


def test_list_words_items_match_glossary_shape(client, headers):
    list_id = create_list(client, headers)
    user_word_id = save_word(client, headers)
    add(client, headers, list_id, user_word_id)

    item = client.get(f"/lists/{list_id}/words", headers=headers).json()["items"][0]
    glossary_item = client.get("/glossary/words", headers=headers).json()["items"][0]

    assert item == glossary_item


def test_list_words_pagination(client, headers):
    list_id = create_list(client, headers)
    for word in ["apple", "banana", "cherry"]:
        add(client, headers, list_id, save_word(client, headers, word))

    response = client.get(f"/lists/{list_id}/words?limit=2&offset=2", headers=headers)

    assert response.status_code == 200
    body = response.json()
    assert body["total"] == 3
    assert [item["word"] for item in body["items"]] == ["apple"]


def test_list_words_rejects_bad_limit(client, headers):
    list_id = create_list(client, headers)

    response = client.get(f"/lists/{list_id}/words?limit=0", headers=headers)

    assert response.status_code == 422


def test_list_words_of_other_users_list_returns_404(client, headers, other_headers):
    list_id = create_list(client, other_headers)

    assert client.get(f"/lists/{list_id}/words", headers=headers).status_code == 404


def test_list_words_requires_auth(client, headers):
    list_id = create_list(client, headers)

    assert client.get(f"/lists/{list_id}/words").status_code == 401


# --- lists on the saved word ---


def test_saved_word_shows_its_lists_sorted_by_name(client, headers):
    verbs = create_list(client, headers, "verbs")
    business = create_list(client, headers, "Business")
    create_list(client, headers, "Unused")
    user_word_id = save_word(client, headers)
    add(client, headers, verbs, user_word_id)
    add(client, headers, business, user_word_id)

    body = client.get(f"/glossary/words/{user_word_id}", headers=headers).json()

    assert body["lists"] == [
        {"id": business, "name": "Business"},
        {"id": verbs, "name": "verbs"},
    ]


def test_new_saved_word_is_in_no_list(client, headers):
    create_list(client, headers)

    response = client.post("/glossary/words", json={"word": "apple"}, headers=headers)

    assert response.json()["lists"] == []


def test_saved_word_list_chip_follows_rename(client, headers):
    list_id = create_list(client, headers, "Verbs")
    user_word_id = save_word(client, headers)
    add(client, headers, list_id, user_word_id)
    client.patch(f"/lists/{list_id}", json={"name": "Actions"}, headers=headers)

    body = client.get("/glossary/words", headers=headers).json()

    assert body["items"][0]["lists"] == [{"id": list_id, "name": "Actions"}]

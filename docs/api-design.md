# API Design

This document lists the API's endpoints. Implemented today: `GET /`, `GET /health`, the three `/auth` endpoints, `GET /dictionary/lookup/{word}` and the `/glossary` endpoints below. Everything else is planned.

## Auth

- `POST /auth/register`: create a user account.
- `POST /auth/login`: authenticate and return access token.
- `GET /auth/me`: return the current authenticated user.

## Dictionary

- `GET /dictionary/lookup/{word}`: look up a word from cached data or an external provider. Each definition has an `id`, which can be sent as `definition_id` when saving the word.
  Authentication is optional. With no token the lookup works anonymously. With a valid bearer token the response also carries `user_word_id`, the caller's saved glossary word for this word, or `null` if they have not saved it (always `null` for anonymous callers). An invalid or expired token returns `401`. Responses send `Vary: Authorization`, and signed-in responses send `Cache-Control: private, no-store` so no shared cache stores one user's saved state.
- `GET /dictionary/words/{word_id}`: retrieve stored dictionary data for a word.

## User Glossary

All glossary routes require a bearer token. A saved word or note that belongs to another user returns `404`, never `403`, so ids of other users' data are not revealed.

- `POST /glossary/words`: save a word. Body `{word, definition_id?, context_sentence?}`. The word is resolved through the dictionary lookup, which creates the shared `Word` if needed. Returns `201`. Already saved by this user: `409`. `definition_id` not belonging to that word: `422`. Unknown word: `404`. Dictionary provider down: `502`.
- `GET /glossary/words?limit=20&offset=0&q=`: list the current user's saved words, newest first. Returns `{items, total}`. `limit` is 1 to 100. `q` is a case-insensitive substring match on the word text.
- `GET /glossary/words/{user_word_id}`: one saved word with its word text, chosen definition, context sentence, learning status and notes.
  Every saved word in a response also has `short_definition`: the chosen definition's text, or the word's first dictionary meaning when none is chosen. Lists use it as a one-line summary.
  Every saved word also has `lists`: `[{id, name}]`, the lists it is in, sorted by name. A new word is in no list.
- `PATCH /glossary/words/{user_word_id}`: update any of `definition_id`, `context_sentence`, `learning_status` (`new`, `learning`, `known`). Only fields in the body change. Sending `null` clears `definition_id` or `context_sentence`.
- `DELETE /glossary/words/{user_word_id}`: remove a saved word and its notes. Returns `204`. The shared dictionary `Word` is never deleted.
- `POST /glossary/words/{user_word_id}/notes`: add a note. Body `{note}`, 1 to 2000 characters after trimming. Returns `201`.
- `PATCH /glossary/words/{user_word_id}/notes/{note_id}`: change a note's text. Body `{note}`, up to 2000 characters after trimming. Returns the note. Blank text deletes the note and returns `204`.
- `DELETE /glossary/words/{user_word_id}/notes/{note_id}`: delete a note. Returns `204`.

A malformed id in the path returns `422`.

## Lists

A list is a user-named group of saved words. A saved word can be in any number of lists. All list routes require a bearer token. A list or saved word that belongs to another user returns `404`, never `403`. A malformed id in the path returns `422`.

- `GET /lists`: the current user's lists, sorted by name (ignoring case). Each item is `{id, name, word_count}`.
- `POST /lists`: create a list. Body `{name}`, 1 to 80 characters after trimming. Returns `201` with the list. A list with the same name, ignoring case, already exists: `409`.
- `PATCH /lists/{list_id}`: rename a list. Same body and rules as create. Changing only the case of the list's own name is allowed.
- `DELETE /lists/{list_id}`: delete the list. Returns `204`. The saved words in it are kept.
- `GET /lists/{list_id}/words?limit=20&offset=0`: the saved words in the list, most recently added first. Returns `{items, total}`, with items shaped like `GET /glossary/words`. `limit` is 1 to 100.
- `PUT /lists/{list_id}/words/{user_word_id}`: add a saved word to the list. Returns `204`. Adding a word that is already in the list also returns `204`.
- `DELETE /lists/{list_id}/words/{user_word_id}`: remove a saved word from the list. Returns `204`, also when the word was not in the list.

Deleting a saved word removes it from all its lists.

## Reviews

- `GET /reviews/due`: list words due for review.
- `POST /reviews/{user_word_id}/attempts`: record a review attempt.
- `GET /reviews/history`: list review history.

## Tags

- `GET /tags`: list user tags.
- `POST /tags`: create a tag.
- `PATCH /tags/{tag_id}`: update a tag.
- `DELETE /tags/{tag_id}`: delete a tag.
- `POST /glossary/words/{user_word_id}/tags/{tag_id}`: attach a tag.
- `DELETE /glossary/words/{user_word_id}/tags/{tag_id}`: detach a tag.

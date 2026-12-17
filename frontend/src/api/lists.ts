import type { QueryClient } from "@tanstack/react-query";

import { request } from "./client";
import { GLOSSARY_KEY, GLOSSARY_PAGE_SIZE, type UserWordList } from "./glossary";

export type WordList = {
  id: string;
  name: string;
  description: string | null;
  word_count: number;
  created_at: string;
};

export type WordListRef = {
  id: string;
  name: string;
};

// List keys sit under GLOSSARY_KEY, so any glossary change (such as deleting
// a word) also refreshes list counts and list pages.
export const wordListKeys = {
  all: (userId: string) => [...GLOSSARY_KEY, userId, "word-lists"] as const,
  words: (userId: string, listId: string, page: number) =>
    [...GLOSSARY_KEY, userId, "word-lists", listId, "words", { page }] as const,
};

// After any list change: refetch lists, list pages and words (for their
// chips), so counts and chips update without a page refresh.
export function refreshListData(queryClient: QueryClient, userId: string) {
  return queryClient.invalidateQueries({ queryKey: [...GLOSSARY_KEY, userId] });
}

const JSON_HEADERS = { "Content-Type": "application/json" };

function listPath(listId: string): string {
  return `/lists/${encodeURIComponent(listId)}`;
}

function itemPath(listId: string, userWordId: string): string {
  return `${listPath(listId)}/words/${encodeURIComponent(userWordId)}`;
}

export function getLists(): Promise<WordList[]> {
  return request<WordList[]>("/lists");
}

// An empty description is stored as no description.
export function createList(name: string, description = ""): Promise<WordList> {
  return request<WordList>("/lists", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ name, description }),
  });
}

export function updateList(
  listId: string,
  name: string,
  description: string,
): Promise<WordList> {
  return request<WordList>(listPath(listId), {
    method: "PATCH",
    headers: JSON_HEADERS,
    body: JSON.stringify({ name, description }),
  });
}

// Removes the list only; its words stay in the glossary.
export function deleteList(listId: string): Promise<void> {
  return request<void>(listPath(listId), { method: "DELETE" });
}

export function listWordsInList(listId: string, page: number): Promise<UserWordList> {
  const params = new URLSearchParams({
    limit: String(GLOSSARY_PAGE_SIZE),
    offset: String((page - 1) * GLOSSARY_PAGE_SIZE),
  });

  return request<UserWordList>(`${listPath(listId)}/words?${params}`);
}

// Adding a word that is already in the list is fine (still 204).
export function addWordToList(listId: string, userWordId: string): Promise<void> {
  return request<void>(itemPath(listId, userWordId), { method: "PUT" });
}

export function removeWordFromList(listId: string, userWordId: string): Promise<void> {
  return request<void>(itemPath(listId, userWordId), { method: "DELETE" });
}

/**
 * Saved words whose text contains `q` (up to 100), with the lists each is
 * in: lets the Lists tab's search find lists by the words in them.
 */
export function searchSavedWords(q: string): Promise<UserWordList> {
  const params = new URLSearchParams({ limit: "100", offset: "0", q });
  return request<UserWordList>(`/glossary/words?${params}`);
}

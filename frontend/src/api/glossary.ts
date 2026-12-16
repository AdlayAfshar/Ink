import { request } from "./client";
import type { WordListRef } from "./lists";

export type LearningStatus = "new" | "learning" | "known";

export const LEARNING_STATUSES: LearningStatus[] = ["new", "learning", "known"];

export type SavedDefinition = {
  id: string;
  part_of_speech: string | null;
  definition: string;
};

export type UserWordNote = {
  id: string;
  note: string;
  created_at: string;
};

export type UserWord = {
  id: string;
  word: string;
  definition: SavedDefinition | null;
  // One line for lists: the chosen meaning, else the word's first meaning.
  short_definition: string | null;
  context_sentence: string | null;
  learning_status: LearningStatus;
  saved_at: string;
  last_reviewed_at: string | null;
  next_review_at: string | null;
  notes: UserWordNote[];
  // The lists this word is in, sorted by name.
  lists: WordListRef[];
};

export type UserWordList = {
  items: UserWord[];
  total: number;
};

export const GLOSSARY_PAGE_SIZE = 20;

// Every glossary query key starts with this, so one invalidation refreshes
// the list and word pages after any change.
export const GLOSSARY_KEY = ["glossary"] as const;

// Keys are scoped by user id so one user's data is never served to another
// from the cache.
export const glossaryKeys = {
  lists: (userId: string) => [...GLOSSARY_KEY, userId, "list"] as const,
  list: (userId: string, q: string, page: number) =>
    [...GLOSSARY_KEY, userId, "list", { q, page }] as const,
  word: (userId: string, userWordId: string) =>
    [...GLOSSARY_KEY, userId, "word", userWordId] as const,
};

function wordPath(userWordId: string): string {
  return `/glossary/words/${encodeURIComponent(userWordId)}`;
}

const JSON_HEADERS = { "Content-Type": "application/json" };

export function saveWord(word: string): Promise<UserWord> {
  return request<UserWord>("/glossary/words", {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ word }),
  });
}

export function listWords(q: string, page: number): Promise<UserWordList> {
  const params = new URLSearchParams({
    limit: String(GLOSSARY_PAGE_SIZE),
    offset: String((page - 1) * GLOSSARY_PAGE_SIZE),
  });

  if (q) {
    params.set("q", q);
  }

  return request<UserWordList>(`/glossary/words?${params}`);
}

export function getWord(userWordId: string): Promise<UserWord> {
  return request<UserWord>(wordPath(userWordId));
}

export function updateLearningStatus(
  userWordId: string,
  learningStatus: LearningStatus,
): Promise<UserWord> {
  return request<UserWord>(wordPath(userWordId), {
    method: "PATCH",
    headers: JSON_HEADERS,
    body: JSON.stringify({ learning_status: learningStatus }),
  });
}

export function deleteWord(userWordId: string): Promise<void> {
  return request<void>(wordPath(userWordId), { method: "DELETE" });
}

export function addNote(userWordId: string, note: string): Promise<UserWordNote> {
  return request<UserWordNote>(`${wordPath(userWordId)}/notes`, {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({ note }),
  });
}

// Blank text deletes the note on the server, which then answers 204.
export async function updateNote(
  userWordId: string,
  noteId: string,
  note: string,
): Promise<UserWordNote | null> {
  const result = await request<UserWordNote | undefined>(
    `${wordPath(userWordId)}/notes/${encodeURIComponent(noteId)}`,
    { method: "PATCH", headers: JSON_HEADERS, body: JSON.stringify({ note }) },
  );

  return result ?? null;
}

export function formatDate(value: string): string {
  return new Date(value).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function statusLabel(status: LearningStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

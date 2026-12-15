import { useCallback, useState } from "react";

const MAX_ITEMS = 6;

const ANONYMOUS_KEY = "ink.searchHistory.anonymous";

// Signed-in users get a list per account; signed-out visitors get a list for
// this browser, which moves into the account at the next login.
function storageKey(userId: string | null): string {
  return userId ? `ink.searchHistory.user.${userId}` : ANONYMOUS_KEY;
}

function read(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(value)
      ? value.filter((item): item is string => typeof item === "string").slice(0, MAX_ITEMS)
      : [];
  } catch {
    return [];
  }
}

function write(key: string, items: string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // Storage full or blocked: history is a convenience, so carry on.
  }
}

// Newest first, no duplicates (ignoring case), at most MAX_ITEMS.
function merge(newer: string[], older: string[]): string[] {
  const seen = new Set<string>();

  return [...newer, ...older]
    .filter((item) => {
      const lower = item.toLowerCase();

      if (seen.has(lower)) {
        return false;
      }

      seen.add(lower);
      return true;
    })
    .slice(0, MAX_ITEMS);
}

// Reads a list. For an account, searches made before logging in are added on
// top once, then the signed-out list is cleared so they never move twice.
function load(key: string): string[] {
  if (key === ANONYMOUS_KEY) {
    return read(key);
  }

  const before = read(ANONYMOUS_KEY);

  if (before.length === 0) {
    return read(key);
  }

  const items = merge(before, read(key));
  write(key, items);

  try {
    localStorage.removeItem(ANONYMOUS_KEY);
  } catch {
    // Ignore: the worst case is the same words merging again.
  }

  return items;
}

export function useSearchHistory(userId: string | null) {
  const key = storageKey(userId);
  const [state, setState] = useState(() => ({ key, items: load(key) }));

  // Switch lists when the user logs in or out.
  let items = state.items;

  if (state.key !== key) {
    items = load(key);
    setState({ key, items });
  }

  const update = useCallback(
    (change: (items: string[]) => string[]) => {
      setState((current) => {
        const next = change(current.key === key ? current.items : load(key));
        write(key, next);
        return { key, items: next };
      });
    },
    [key],
  );

  const add = useCallback((word: string) => update((current) => merge([word], current)), [update]);

  const remove = useCallback(
    (word: string) => update((current) => current.filter((item) => item !== word)),
    [update],
  );

  return { items, add, remove };
}

import { useCallback, useEffect, useRef, useState } from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router";

import { GLOSSARY_PAGE_SIZE, listWords } from "../api/glossary";
import {
  addWordToList,
  createList,
  deleteList,
  getLists,
  listWordsInList,
  refreshListData,
  removeWordFromList,
  renameList,
  searchSavedWords,
  wordListKeys,
  type WordList,
} from "../api/lists";
import { useAuth } from "../auth/useAuth";
import { GlossaryTabs } from "../components/GlossaryTabs";
import { useFeedback } from "../feedback/FeedbackContext";
import { useDismiss } from "../hooks/useDismiss";

function wordCount(count: number): string {
  return `${count} ${count === 1 ? "word" : "words"}`;
}

function readPage(value: string | null): number {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

/** The "Create a new list" dialog behind the "+ New list" button. */
function NewListDialog({ onClose }: { onClose: (created?: WordList) => void }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const trimmed = name.trim();

  useEffect(() => {
    ref.current?.showModal();
  }, []);

  const create = useMutation({
    mutationFn: createList,
    onSuccess: (list) => onClose(list),
    onSettled: () => refreshListData(queryClient, user?.id ?? ""),
  });

  return (
    <dialog
      ref={ref}
      className="list-dialog"
      aria-labelledby="new-list-title"
      onClose={() => onClose()}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();

          if (trimmed && !create.isPending) {
            create.mutate(trimmed);
          }
        }}
      >
        <h3 id="new-list-title">Create a new list</h3>
        <label className="field">
          Name *
          <input
            type="text"
            value={name}
            maxLength={80}
            required
            placeholder="e.g. IELTS writing"
            autoComplete="off"
            autoFocus
            onChange={(event) => {
              setName(event.target.value);
              create.reset();
            }}
          />
        </label>
        {create.isError && (
          <p className="field-error" role="alert">
            {create.error.message}
          </p>
        )}
        <div className="list-dialog-actions">
          <button
            type="button"
            className="btn secondary"
            onClick={() => onClose()}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn"
            disabled={!trimmed || create.isPending}
          >
            {create.isPending ? "Creating…" : "Create list"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

/** "+ Add words": pick saved words that are not in the list yet. */
function AddWordsPanel({
  list,
  onDone,
}: {
  list: WordList;
  onDone: () => void;
}) {
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const queryClient = useQueryClient();
  const { showToast } = useFeedback();
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const q = search.trim();

  const words = useQuery({
    queryKey: [...wordListKeys.all(userId), "add-words", q],
    queryFn: () => listWords(q, 1),
    enabled: Boolean(user),
    placeholderData: keepPreviousData,
  });
  const inList = (item: { lists: { id: string }[] }) =>
    item.lists.some((ref) => ref.id === list.id);
  // While searching, words already in the list stay in the results, marked,
  // so a search for one doesn't look like the word was never saved.
  const choices = (words.data?.items ?? []).filter(
    (item) => q || !inList(item),
  );

  const add = useMutation({
    mutationFn: async (ids: string[]) => {
      const results = await Promise.allSettled(
        ids.map((id) => addWordToList(list.id, id)),
      );
      return results.filter((result) => result.status === "fulfilled").length;
    },
    onSuccess: (added) => {
      showToast(`Added ${wordCount(added)} to ${list.name}.`);
      onDone();
    },
    onSettled: () => refreshListData(queryClient, userId),
  });

  function toggle(id: string) {
    setPicked((current) => {
      const next = new Set(current);

      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }

      return next;
    });
  }

  return (
    <form
      className="list-add-picker"
      onSubmit={(event) => {
        event.preventDefault();
        add.mutate([...picked]);
      }}
    >
      <input
        type="search"
        value={search}
        placeholder="Search words..."
        aria-label="Search your saved words"
        autoComplete="off"
        autoFocus
        onChange={(event) => setSearch(event.target.value)}
      />
      <div className="list-add-options">
        {words.isPending ? (
          <p className="muted">Loading…</p>
        ) : choices.length === 0 ? (
          <p className="muted">
            {q
              ? "No matching words."
              : "All your saved words are already in this list."}
          </p>
        ) : (
          choices.map((item) =>
            inList(item) ? (
              <div key={item.id} className="list-add-option already-in">
                <input
                  type="checkbox"
                  className="select-checkbox"
                  checked
                  disabled
                  aria-label={`${item.word} is already in this list`}
                />
                <span>
                  <strong>{item.word}</strong>
                  <small>{item.short_definition ?? "—"}</small>
                </span>
                <span className="already-in-tag">Already in this list</span>
              </div>
            ) : (
              <label key={item.id} className="list-add-option">
                <input
                  type="checkbox"
                  className="select-checkbox"
                  checked={picked.has(item.id)}
                  onChange={() => toggle(item.id)}
                />
                <span>
                  <strong>{item.word}</strong>
                  <small>{item.short_definition ?? "—"}</small>
                </span>
              </label>
            ),
          )
        )}
      </div>
      <div className="list-add-footer">
        <span className="list-add-count">{picked.size} selected</span>
        <button type="button" className="bulk-cancel" onClick={onDone}>
          Cancel
        </button>
        <button
          type="submit"
          className="list-add-submit"
          disabled={picked.size === 0 || add.isPending}
        >
          {add.isPending
            ? "Adding…"
            : picked.size > 0
              ? `＋ Add ${wordCount(picked.size)}`
              : "＋ Add words"}
        </button>
      </div>
    </form>
  );
}

const SORTS = {
  newest: {
    label: "Newest first",
    compare: (a: WordList, b: WordList) =>
      b.created_at.localeCompare(a.created_at),
  },
  oldest: {
    label: "Oldest first",
    compare: (a: WordList, b: WordList) =>
      a.created_at.localeCompare(b.created_at),
  },
  "name-asc": {
    label: "Name (A–Z)",
    compare: (a: WordList, b: WordList) => byName(a, b),
  },
  "name-desc": {
    label: "Name (Z–A)",
    compare: (a: WordList, b: WordList) => byName(b, a),
  },
  "most-words": {
    label: "Most words",
    compare: (a: WordList, b: WordList) =>
      b.word_count - a.word_count || byName(a, b),
  },
  "fewest-words": {
    label: "Fewest words",
    compare: (a: WordList, b: WordList) =>
      a.word_count - b.word_count || byName(a, b),
  },
};

type SortKey = keyof typeof SORTS;

const SORT_STORAGE_KEY = "ink.lists.sort";

function byName(a: WordList, b: WordList): number {
  return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
}

function readSort(): SortKey {
  const saved = localStorage.getItem(SORT_STORAGE_KEY);
  return saved && saved in SORTS ? (saved as SortKey) : "name-asc";
}

/** The ⇅ button beside the lists search: how the lists are ordered. */
function ListSortMenu({
  sort,
  onSort,
}: {
  sort: SortKey;
  onSort: (sort: SortKey) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close, buttonRef);

  return (
    <div className="row-menu" ref={ref}>
      <button
        ref={buttonRef}
        type="button"
        className="lists-sort-toggle"
        aria-label={`Sort lists: ${SORTS[sort].label}`}
        title={`Sort: ${SORTS[sort].label}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          aria-hidden="true"
          className="icon-stroke"
        >
          <path d="M7 4v16m0 0-3-3m3 3 3-3M17 20V4m0 0-3 3m3-3 3 3" />
        </svg>
      </button>
      {open && (
        <div
          className="menu lists-sort-menu"
          role="menu"
          aria-label="Sort lists"
        >
          {(Object.keys(SORTS) as SortKey[]).map((key) => (
            <button
              key={key}
              type="button"
              role="menuitemradio"
              aria-checked={key === sort}
              onClick={() => {
                onSort(key);
                setOpen(false);
              }}
            >
              {SORTS[key].label}
              {key === sort && <span aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The ⋯ menu next to the list name. */
function ListActionsMenu({
  onRename,
  onDelete,
}: {
  onRename: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close, buttonRef);

  function choose(action: () => void) {
    setOpen(false);
    action();
  }

  return (
    <div className="row-menu" ref={ref}>
      <button
        ref={buttonRef}
        type="button"
        className="list-actions-toggle"
        aria-label="List actions"
        title="List actions"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        ⋯
      </button>
      {open && (
        <div className="menu" role="menu">
          <button
            type="button"
            role="menuitem"
            onClick={() => choose(onRename)}
          >
            Rename
          </button>
          <button
            type="button"
            role="menuitem"
            className="danger-text"
            onClick={() => choose(onDelete)}
          >
            Delete list
          </button>
        </div>
      )}
    </div>
  );
}

function ListDetail({ list }: { list: WordList }) {
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { showToast } = useFeedback();
  const [searchParams, setSearchParams] = useSearchParams();
  const page = readPage(searchParams.get("page"));
  const [action, setAction] = useState<"" | "rename" | "delete" | "add">("");
  const [name, setName] = useState(list.name);

  const words = useQuery({
    queryKey: wordListKeys.words(userId, list.id, page),
    queryFn: () => listWordsInList(list.id, page),
    enabled: Boolean(user),
    placeholderData: keepPreviousData,
  });

  const refresh = () => refreshListData(queryClient, userId);

  const rename = useMutation({
    mutationFn: (newName: string) => renameList(list.id, newName),
    onSuccess: () => setAction(""),
    onSettled: refresh,
  });

  // Deleting a list never deletes its words from the glossary.
  const remove = useMutation({
    mutationFn: () => deleteList(list.id),
    onSuccess: () => {
      showToast(`Deleted the list “${list.name}”.`);
      navigate("/glossary/lists", { replace: true });
    },
    onSettled: refresh,
  });

  const removeWord = useMutation({
    mutationFn: ({ id }: { id: string; word: string }) =>
      removeWordFromList(list.id, id),
    onSuccess: (_, { word }) => showToast(`Removed ${word} from ${list.name}.`),
    onSettled: refresh,
  });

  const items = words.data?.items ?? [];
  const totalPages = Math.max(
    1,
    Math.ceil((words.data?.total ?? 0) / GLOSSARY_PAGE_SIZE),
  );
  const pageIsPastEnd =
    Boolean(words.data) && !words.isPlaceholderData && page > totalPages;

  // After removing the last words on the last page, step back to a real page.
  useEffect(() => {
    if (pageIsPastEnd) {
      setSearchParams(totalPages > 1 ? { page: String(totalPages) } : {}, {
        replace: true,
      });
    }
  }, [pageIsPastEnd, totalPages, setSearchParams]);

  function goToPage(nextPage: number) {
    setSearchParams(nextPage > 1 ? { page: String(nextPage) } : {});
  }

  const trimmed = name.trim();

  return (
    <div className="list-detail">
      {/* The name sits in a band; its actions are one joined group on the
          band's right, so they read as controls, not part of the name. */}
      <div className="list-detail-head">
        <div className="list-detail-name">
          <h2 className="list-detail-title">{list.name}</h2>
          <span className="muted">{wordCount(list.word_count)}</span>
        </div>
        <div className="list-head-actions">
          <button
            type="button"
            className="list-add-words"
            onClick={() => setAction("add")}
          >
            + Add words
          </button>
          <ListActionsMenu
            onRename={() => {
              setName(list.name);
              rename.reset();
              setAction("rename");
            }}
            onDelete={() => setAction("delete")}
          />
        </div>
      </div>

      {action === "rename" && (
        <form
          className="list-rename-form"
          onSubmit={(event) => {
            event.preventDefault();

            if (trimmed === list.name) {
              setAction("");
            } else if (trimmed && !rename.isPending) {
              rename.mutate(trimmed);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setAction("");
            }
          }}
        >
          <input
            type="text"
            value={name}
            maxLength={80}
            aria-label="List name"
            autoFocus
            onFocus={(event) => event.target.select()}
            onChange={(event) => {
              setName(event.target.value);
              rename.reset();
            }}
          />
          <button
            type="submit"
            className="btn secondary"
            disabled={!trimmed || rename.isPending}
          >
            {rename.isPending ? "Saving…" : "Save name"}
          </button>
          <button
            type="button"
            className="btn secondary"
            onClick={() => setAction("")}
          >
            Cancel
          </button>
          {rename.isError && (
            <p className="field-error" role="alert">
              {rename.error.message}
            </p>
          )}
        </form>
      )}

      {action === "delete" && (
        <div
          className="note"
          role="alertdialog"
          aria-label={`Delete ${list.name}`}
        >
          <strong>Delete this list?</strong>
          <span>Its words stay in your glossary.</span>
          <div className="split-actions">
            <button
              type="button"
              className="btn danger"
              autoFocus
              disabled={remove.isPending}
              onClick={() => remove.mutate()}
            >
              {remove.isPending ? "Deleting…" : "Delete"}
            </button>
            <button
              type="button"
              className="btn secondary"
              onClick={() => setAction("")}
            >
              Cancel
            </button>
          </div>
          {remove.isError && (
            <p className="field-error" role="alert">
              Couldn't delete the list. Try again.
            </p>
          )}
        </div>
      )}

      {action === "add" && (
        <AddWordsPanel list={list} onDone={() => setAction("")} />
      )}

      {removeWord.isError && (
        <p className="field-error" role="alert">
          Couldn't remove the word. Try again.
        </p>
      )}

      {words.error ? (
        <p className="field-error" role="alert">
          {words.error.message}
        </p>
      ) : words.isPending ? (
        <p className="muted">Loading…</p>
      ) : items.length === 0 ? (
        <div className="note">
          <strong>No words yet</strong>
          <span>Use + Add words, or add a word from its Organise box.</span>
        </div>
      ) : (
        <ul
          className={`list-word-list${words.isPlaceholderData ? " is-loading" : ""}`}
        >
          {items.map((item) => (
            // One compact row: word, its definition on one line, and a ×
            // that shows on hover.
            <li key={item.id} className="list-word-card">
              <Link
                to={`/glossary/lists/${list.id}/words/${item.id}`}
                state={page > 1 ? { page } : null}
                className="list-word-name"
              >
                {item.word}
              </Link>
              <span className="list-word-def">
                {item.short_definition ?? "—"}
              </span>
              <button
                type="button"
                className="list-word-remove"
                aria-label={`Remove ${item.word} from ${list.name}`}
                title="Remove from list"
                disabled={removeWord.isPending}
                onClick={() =>
                  removeWord.mutate({ id: item.id, word: item.word })
                }
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      {totalPages > 1 && (
        <nav className="pagination list-pagination" aria-label="List pages">
          <span aria-live="polite">
            Page {Math.min(page, totalPages)} of {totalPages}
          </span>
          <button
            type="button"
            className="icon-button"
            aria-label="Previous page"
            disabled={page <= 1}
            onClick={() => goToPage(page - 1)}
          >
            ‹
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label="Next page"
            disabled={page >= totalPages || words.isPlaceholderData}
            onClick={() => goToPage(page + 1)}
          >
            ›
          </button>
        </nav>
      )}
    </div>
  );
}

export function ListsPage() {
  const { listId } = useParams();
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  // The chosen order is kept for the next visit.
  const [sort, setSort] = useState<SortKey>(readSort);

  function changeSort(next: SortKey) {
    setSort(next);
    localStorage.setItem(SORT_STORAGE_KEY, next);
  }

  const lists = useQuery({
    queryKey: wordListKeys.all(userId),
    queryFn: getLists,
    enabled: Boolean(user),
  });

  const all = lists.data ?? [];
  const selected = all.find((list) => list.id === listId);
  const query = search.trim().toLocaleLowerCase();

  // The search finds lists by their name and by the words in them.
  const wordHits = useQuery({
    queryKey: [...wordListKeys.all(userId), "search", query],
    queryFn: () => searchSavedWords(query),
    enabled: Boolean(user) && query.length > 0,
    placeholderData: keepPreviousData,
  });
  const wordsByList = new Map<string, string[]>();

  if (query) {
    for (const item of wordHits.data?.items ?? []) {
      for (const ref of item.lists) {
        wordsByList.set(ref.id, [
          ...(wordsByList.get(ref.id) ?? []),
          item.word,
        ]);
      }
    }
  }

  const shown = all
    .filter(
      (list) =>
        list.name.toLocaleLowerCase().includes(query) ||
        wordsByList.has(list.id),
    )
    .sort(SORTS[sort].compare);

  // As in the prototype, the first list is open when none is chosen.
  if (!listId && all.length > 0) {
    return <Navigate to={`/glossary/lists/${all[0].id}`} replace />;
  }

  let detail: React.ReactNode;

  if (lists.error) {
    detail = (
      <p className="field-error" role="alert">
        {lists.error.message}
      </p>
    );
  } else if (lists.isPending) {
    detail = <p className="muted">Loading…</p>;
  } else if (selected) {
    detail = <ListDetail key={selected.id} list={selected} />;
  } else if (listId) {
    detail = (
      <div className="note">
        <strong>List not found</strong>
        <span>It may have been deleted.</span>
      </div>
    );
  } else {
    detail = (
      <div className="note">
        <strong>No lists yet</strong>
        <span>Create a list to keep words together for a study goal.</span>
      </div>
    );
  }

  return (
    <section className="glossary-page">
      <h1 className="visually-hidden">Lists</h1>
      <GlossaryTabs />

      {!lists.isPending && !lists.error && all.length === 0 ? (
        // No lists at all: an empty bookshelf whose first book is "+".
        <div className="panel lists-shelf">
          <div className="shelf-row" aria-hidden="true">
            <span className="shelf-ghost" style={{ height: 90 }} />
            <span className="shelf-ghost" style={{ height: 100 }} />
            <span className="shelf-ghost" style={{ height: 80 }} />
            <span className="shelf-ghost" style={{ height: 96 }} />
          </div>
          <button
            type="button"
            className="shelf-add"
            aria-label="Create your first list"
            title="Create a list"
            onClick={() => setCreating(true)}
          >
            +
          </button>
          <h2>Your shelf is empty</h2>
          <p className="muted">
            Each list is a book of words. Click + to make the first one.
          </p>
        </div>
      ) : (
        <div className="lists-layout">
          <div className="lists-column">
            <div className="lists-column-head">
              <h2>Lists</h2>
              <button
                type="button"
                className="btn new-list-button"
                onClick={() => setCreating(true)}
              >
                + New list
              </button>
            </div>
            {all.length > 0 && (
              <>
                <div className="lists-search-row">
                  <input
                    type="search"
                    className="lists-search"
                    value={search}
                    placeholder="Search lists or words..."
                    aria-label="Search lists or words"
                    onChange={(event) => setSearch(event.target.value)}
                  />
                  <ListSortMenu sort={sort} onSort={changeSort} />
                </div>
                <p className="lists-sorted-by">
                  Sorted by <strong>{SORTS[sort].label}</strong>
                </p>
                <ul className="lists-overview">
                  {shown.map((list) => (
                    <li key={list.id}>
                      <Link
                        to={`/glossary/lists/${list.id}`}
                        className={`list-overview-item${list.id === listId ? " active" : ""}`}
                        aria-current={list.id === listId ? "page" : undefined}
                      >
                        <span className="list-art" aria-hidden="true">
                          ▤
                        </span>
                        <span>
                          <strong>{list.name}</strong>
                          <small>{wordCount(list.word_count)}</small>
                          {wordsByList.has(list.id) && (
                            <span className="list-word-hits">
                              {wordsByList.get(list.id)?.join(", ")}
                            </span>
                          )}
                        </span>
                      </Link>
                    </li>
                  ))}
                  {shown.length === 0 && (
                    <li className="muted">No lists found.</li>
                  )}
                </ul>
              </>
            )}
          </div>

          <div className="lists-detail-column">{detail}</div>
        </div>
      )}

      {creating && (
        <NewListDialog
          onClose={(created) => {
            setCreating(false);

            if (created) {
              navigate(`/glossary/lists/${created.id}`);
            }
          }}
        />
      )}
    </section>
  );
}

import { useCallback, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  addWordToList,
  getLists,
  refreshListData,
  wordListKeys,
  type WordListRef,
} from "../api/lists";
import { useAuth } from "../auth/useAuth";
import { useFeedback } from "../feedback/FeedbackContext";
import { useDismiss } from "../hooks/useDismiss";
import { ListPreview } from "./ListPreview";
import { NewListForm } from "./NewListForm";

type SelectedWord = { id: string; word: string; lists: WordListRef[] };
type AddResult = { list: WordListRef; added: number; already: number; failed: number };

function isIn(word: SelectedWord, listId: string): boolean {
  return word.lists.some((ref) => ref.id === listId);
}

// One PUT for each word not in the list yet; the rest are counted, not sent.
async function addAll(list: WordListRef, words: SelectedWord[]): Promise<AddResult> {
  const missing = words.filter((word) => !isIn(word, list.id));
  const results = await Promise.allSettled(
    missing.map((word) => addWordToList(list.id, word.id)),
  );

  return {
    list,
    added: results.filter((result) => result.status === "fulfilled").length,
    already: words.length - missing.length,
    failed: results.filter((result) => result.status === "rejected").length,
  };
}

function wordCount(count: number): string {
  return `${count} ${count === 1 ? "word" : "words"}`;
}

/** The bulk "Add to list" button in the Glossary table toolbar. */
export function AddToListMenu({
  words,
  onDone,
}: {
  words: SelectedWord[];
  onDone: () => void;
}) {
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const queryClient = useQueryClient();
  const { showToast } = useFeedback();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  // The list under the pointer, and how far down the menu its row starts,
  // so the preview lines up with it.
  const [preview, setPreview] = useState<{ list: WordListRef; top: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  function showPreview(list: WordListRef, row: HTMLElement) {
    const menuTop = menuRef.current?.getBoundingClientRect().top ?? 0;
    setPreview({ list, top: row.getBoundingClientRect().top - menuTop });
  }
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close, buttonRef);

  const lists = useQuery({
    queryKey: wordListKeys.all(userId),
    queryFn: getLists,
    enabled: Boolean(user) && open,
  });

  const query = search.trim().toLocaleLowerCase();
  const matching = (lists.data ?? []).filter((list) =>
    list.name.toLocaleLowerCase().includes(query),
  );

  function report({ list, added, already, failed }: AddResult) {
    let message =
      added === 0 && failed === 0
        ? `${already === 1 ? "This word is" : `All ${already} words are`} already in ${list.name}.`
        : `Added ${wordCount(added)} to ${list.name}.`;

    if (added > 0 && already > 0) {
      message += ` ${already} ${already === 1 ? "was" : "were"} already there.`;
    }

    if (failed > 0) {
      message += ` ${wordCount(failed)} could not be added.`;
    }

    showToast(message);
    setOpen(false);
    onDone();
  }

  const add = useMutation({
    mutationFn: (list: WordListRef) => addAll(list, words),
    onSuccess: report,
    onSettled: () => refreshListData(queryClient, userId),
  });

  return (
    <div className="row-menu bulk-list-menu" ref={ref}>
      <button
        ref={buttonRef}
        type="button"
        className="icon-button"
        aria-label="Add to list"
        title="Add to list"
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={words.length === 0}
        onClick={() => {
          setSearch("");
          setPreview(null);
          setOpen((value) => !value);
        }}
      >
        <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true" className="icon-stroke">
          <path d="M20 20H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2Z" />
          <path d="M12 10v6m-3-3h6" />
        </svg>
      </button>
      {open && (
        <div
          ref={menuRef}
          className="menu left list-picker"
          role="dialog"
          aria-label="Add selected words to a list"
        >
          <input
            type="search"
            className="list-picker-search"
            value={search}
            placeholder="Search lists..."
            aria-label="Search lists"
            autoComplete="off"
            autoFocus
            onChange={(event) => setSearch(event.target.value)}
          />
          {lists.isPending ? (
            <p className="muted">Loading…</p>
          ) : lists.error ? (
            <p className="field-error">Couldn't load your lists.</p>
          ) : lists.data.length > 0 ? (
            <ul className="list-picker-options" onMouseLeave={() => setPreview(null)}>
              {matching.length === 0 && <li className="muted">No matching lists.</li>}
              {matching.map((list) => {
                // How many of the selected words this list already has; when
                // it has them all there is nothing to add.
                const inWords = words.filter((word) => isIn(word, list.id));
                const inCount = inWords.length;
                const allIn = inCount === words.length;

                return (
                  // Pointing at a list (or focusing it) shows its words at once.
                  <li
                    key={list.id}
                    onMouseEnter={(event) => showPreview(list, event.currentTarget)}
                    onFocus={(event) => showPreview(list, event.currentTarget)}
                  >
                    <button
                      type="button"
                      className={allIn ? "all-in" : undefined}
                      disabled={add.isPending || allIn}
                      aria-label={
                        inCount > 0
                          ? `${list.name}, already has ${inWords.map((word) => word.word).join(", ")}`
                          : list.name
                      }
                      onClick={() => add.mutate(list)}
                    >
                      {list.name}
                      {allIn ? (
                        <span className="muted">✓ All in</span>
                      ) : inCount > 0 ? (
                        <span className="muted some-in">
                          {inCount} of {words.length} in
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted">No lists available.</p>
          )}
          <NewListForm
            placeholder="Create list from selection"
            afterCreate={async (list) => report(await addAll(list, words))}
          />
          {add.isError && (
            <p className="field-error" role="alert">
              Couldn't add the words. Try again.
            </p>
          )}
          {preview && (
            <ListPreview
              list={preview.list}
              top={preview.top}
              selectedIds={new Set(words.map((word) => word.id))}
            />
          )}
        </div>
      )}
    </div>
  );
}

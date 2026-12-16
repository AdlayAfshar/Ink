import { useCallback, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";

import { glossaryKeys, type UserWord } from "../api/glossary";
import {
  addWordToList,
  getLists,
  refreshListData,
  removeWordFromList,
  wordListKeys,
  type WordListRef,
} from "../api/lists";
import { useAuth } from "../auth/useAuth";
import { useDismiss } from "../hooks/useDismiss";
import { ListPreview } from "./ListPreview";
import { NewListForm } from "./NewListForm";

type OrganiseBoxProps = {
  userWordId: string;
  word: string;
  // The lists the word is in now, from the saved word.
  lists: WordListRef[];
};

/**
 * The "Organise" box for a saved word: its lists as chips, each with a "−"
 * to take the word out, and a "+" picker to put it in other lists.
 */
export function OrganiseBox({ userWordId, word, lists }: OrganiseBoxProps) {
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  // The list under the pointer, and where its row starts, for the preview.
  const [preview, setPreview] = useState<{ list: WordListRef; top: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  function showPreview(list: WordListRef, row: HTMLElement) {
    const menuTop = menuRef.current?.getBoundingClientRect().top ?? 0;
    setPreview({ list, top: row.getBoundingClientRect().top - menuTop });
  }
  useDismiss(pickerRef, open, close, buttonRef);

  const allLists = useQuery({
    queryKey: wordListKeys.all(userId),
    queryFn: getLists,
    enabled: Boolean(user) && open,
  });

  const memberOf = new Set(lists.map((list) => list.id));

  const wordKey = glossaryKeys.word(userId, userWordId);

  const change = useMutation({
    mutationFn: ({ list, add }: { list: WordListRef; add: boolean }) =>
      add ? addWordToList(list.id, userWordId) : removeWordFromList(list.id, userWordId),
    // Show the chip change at once; the refresh below brings the real state.
    onMutate: ({ list, add }) => {
      queryClient.setQueryData<UserWord>(wordKey, (current) => {
        if (!current) {
          return current;
        }

        const others = current.lists.filter((item) => item.id !== list.id);
        const next = add ? [...others, { id: list.id, name: list.name }] : others;
        next.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
        return { ...current, lists: next };
      });
    },
    onSettled: () => refreshListData(queryClient, userId),
  });

  return (
    <section className="panel side-box organise-box" aria-label="Organise">
      <div className="organise-heading row-menu" ref={pickerRef}>
        <h3 id={`lists-label-${userWordId}`}>Lists</h3>
        <button
          ref={buttonRef}
          type="button"
          className="organise-add"
          aria-label="Choose lists"
          title="Choose lists"
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => {
            setPreview(null);
            setOpen((value) => !value);
          }}
        >
          +
        </button>
        {open && (
          <div
            ref={menuRef}
            className="menu list-picker"
            role="dialog"
            aria-label={`Lists for ${word}`}
          >
            {allLists.isPending ? (
              <p className="muted">Loading…</p>
            ) : allLists.error ? (
              <p className="field-error">Couldn't load your lists.</p>
            ) : allLists.data.length > 0 ? (
              <ul className="list-picker-options" onMouseLeave={() => setPreview(null)}>
                {allLists.data.map((list) => (
                  <li
                    key={list.id}
                    onMouseEnter={(event) => showPreview(list, event.currentTarget)}
                    onFocus={(event) => showPreview(list, event.currentTarget)}
                  >
                    <label>
                      <input
                        type="checkbox"
                        className="select-checkbox"
                        checked={memberOf.has(list.id)}
                        disabled={change.isPending}
                        onChange={(event) => change.mutate({ list, add: event.target.checked })}
                      />
                      <span>{list.name}</span>
                    </label>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">No lists available.</p>
            )}
            <NewListForm
              autoFocus
              afterCreate={(list) => addWordToList(list.id, userWordId)}
            />
            {/* The box sits at the page's right edge, so the preview opens on the left. */}
            {preview && (
              <ListPreview
                list={preview.list}
                top={preview.top}
                selectedIds={new Set([userWordId])}
                side="left"
              />
            )}
          </div>
        )}
      </div>
      {lists.length > 0 && (
        <ul className="organise-chips" aria-labelledby={`lists-label-${userWordId}`}>
          {lists.map((list) => (
            <li key={list.id} className="organise-chip">
              <Link to={`/glossary/lists/${list.id}`}>{list.name}</Link>
              <button
                type="button"
                className="organise-chip-remove"
                aria-label={`Remove ${word} from ${list.name}`}
                title={`Remove word from ${list.name}`}
                disabled={change.isPending}
                onClick={() => change.mutate({ list, add: false })}
              >
                −
              </button>
            </li>
          ))}
        </ul>
      )}
      {change.isError && (
        <p className="field-error" role="alert">
          Couldn't change the lists. Try again.
        </p>
      )}
    </section>
  );
}

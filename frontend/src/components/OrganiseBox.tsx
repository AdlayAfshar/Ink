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
  const pickerRef = useRef<HTMLLIElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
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
      <h3>Organise</h3>
      <div className="organise-row">
        <span className="organise-label" id={`lists-label-${userWordId}`}>
          Lists
        </span>
        <ul className="list-chips" aria-labelledby={`lists-label-${userWordId}`}>
          {lists.map((list) => (
            <li key={list.id} className="list-chip">
              <Link to={`/glossary/lists/${list.id}`}>{list.name}</Link>
              <button
                type="button"
                className="list-chip-remove"
                aria-label={`Remove ${word} from ${list.name}`}
                title="Remove from list"
                disabled={change.isPending}
                onClick={() => change.mutate({ list, add: false })}
              >
                −
              </button>
            </li>
          ))}
          <li className="row-menu" ref={pickerRef}>
            <button
              ref={buttonRef}
              type="button"
              className="list-chip-add"
              aria-label="Add to list"
              title="Add to list"
              aria-expanded={open}
              aria-haspopup="dialog"
              onClick={() => setOpen((value) => !value)}
            >
              +
            </button>
            {open && (
              <div className="menu list-picker" role="dialog" aria-label={`Lists for ${word}`}>
                {allLists.isPending ? (
                  <p className="muted">Loading…</p>
                ) : allLists.error ? (
                  <p className="field-error">Couldn't load your lists.</p>
                ) : allLists.data.length > 0 ? (
                  <ul className="list-picker-options">
                    {allLists.data.map((list) => (
                      <li key={list.id}>
                        <label>
                          <input
                            type="checkbox"
                            className="select-checkbox"
                            checked={memberOf.has(list.id)}
                            disabled={change.isPending}
                            onChange={(event) =>
                              change.mutate({ list, add: event.target.checked })
                            }
                          />
                          <span>{list.name}</span>
                        </label>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">No lists yet.</p>
                )}
                <NewListForm
                  submitLabel="Add"
                  autoFocus
                  afterCreate={(list) => addWordToList(list.id, userWordId)}
                />
              </div>
            )}
          </li>
        </ul>
      </div>
      {change.isError && (
        <p className="field-error" role="alert">
          Couldn't change the lists. Try again.
        </p>
      )}
    </section>
  );
}

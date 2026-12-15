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
import { NewListForm } from "./NewListForm";

type AddResult = { list: WordListRef; added: number; failed: number };

// One PUT per word; adding a word already in the list still counts.
async function addAll(list: WordListRef, userWordIds: string[]): Promise<AddResult> {
  const results = await Promise.allSettled(
    userWordIds.map((id) => addWordToList(list.id, id)),
  );

  return {
    list,
    added: results.filter((result) => result.status === "fulfilled").length,
    failed: results.filter((result) => result.status === "rejected").length,
  };
}

function wordCount(count: number): string {
  return `${count} ${count === 1 ? "word" : "words"}`;
}

/** The bulk "Add to list" button in the Glossary table toolbar. */
export function AddToListMenu({
  userWordIds,
  onDone,
}: {
  userWordIds: string[];
  onDone: () => void;
}) {
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const queryClient = useQueryClient();
  const { showToast } = useFeedback();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(ref, open, close, buttonRef);

  const lists = useQuery({
    queryKey: wordListKeys.all(userId),
    queryFn: getLists,
    enabled: Boolean(user) && open,
  });

  function report({ list, added, failed }: AddResult) {
    const message = `Added ${wordCount(added)} to ${list.name}.`;
    showToast(failed ? `${message} ${wordCount(failed)} could not be added.` : message);
    setOpen(false);
    onDone();
  }

  const add = useMutation({
    mutationFn: (list: WordListRef) => addAll(list, userWordIds),
    onSuccess: report,
    onSettled: () => refreshListData(queryClient, userId),
  });

  return (
    <div className="row-menu bulk-list-menu" ref={ref}>
      <button
        ref={buttonRef}
        type="button"
        className="btn secondary small"
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={userWordIds.length === 0}
        onClick={() => setOpen((value) => !value)}
      >
        Add to list
      </button>
      {open && (
        <div className="menu left list-picker" role="dialog" aria-label="Add selected words to a list">
          {lists.isPending ? (
            <p className="muted">Loading…</p>
          ) : lists.error ? (
            <p className="field-error">Couldn't load your lists.</p>
          ) : lists.data.length > 0 ? (
            <ul className="list-picker-options">
              {lists.data.map((list) => (
                <li key={list.id}>
                  <button
                    type="button"
                    disabled={add.isPending}
                    onClick={() => add.mutate(list)}
                  >
                    {list.name}
                    <span className="muted">{list.word_count}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No lists yet.</p>
          )}
          <NewListForm
            submitLabel="Add"
            autoFocus
            afterCreate={async (list) => report(await addAll(list, userWordIds))}
          />
          {add.isError && (
            <p className="field-error" role="alert">
              Couldn't add the words. Try again.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";

import {
  deleteList,
  getLists,
  refreshListData,
  renameList,
  wordListKeys,
  type WordList,
} from "../api/lists";
import { useAuth } from "../auth/useAuth";
import { GlossaryTabs } from "../components/GlossaryTabs";
import { NewListForm } from "../components/NewListForm";
import { useFeedback } from "../feedback/FeedbackContext";

function wordCount(count: number): string {
  return `${count} ${count === 1 ? "word" : "words"}`;
}

function ListRow({ list }: { list: WordList }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const { showToast } = useFeedback();
  const [mode, setMode] = useState<"view" | "rename" | "delete">("view");
  const [name, setName] = useState(list.name);
  const trimmed = name.trim();
  // After a rename or a cancel, focus goes back to the row's Rename button.
  const focusRename = useRef(false);

  function backToView() {
    focusRename.current = true;
    setMode("view");
  }

  const refresh = () => refreshListData(queryClient, user?.id ?? "");

  const rename = useMutation({
    mutationFn: (newName: string) => renameList(list.id, newName),
    onSuccess: backToView,
    onSettled: refresh,
  });

  const remove = useMutation({
    mutationFn: () => deleteList(list.id),
    onSuccess: () => showToast(`Deleted the list “${list.name}”.`),
    onSettled: refresh,
  });

  if (mode === "rename") {
    return (
      <li className="list-row">
        <form
          className="list-row-form"
          onSubmit={(event) => {
            event.preventDefault();

            if (trimmed === list.name) {
              backToView();
            } else if (trimmed && !rename.isPending) {
              rename.mutate(trimmed);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              backToView();
            }
          }}
        >
          <input
            type="text"
            value={name}
            maxLength={80}
            aria-label={`New name for ${list.name}`}
            autoFocus
            onFocus={(event) => event.target.select()}
            onChange={(event) => {
              setName(event.target.value);
              rename.reset();
            }}
          />
          <button type="submit" className="btn small" disabled={!trimmed || rename.isPending}>
            {rename.isPending ? "Saving…" : "Save"}
          </button>
          <button type="button" className="btn secondary small" onClick={backToView}>
            Cancel
          </button>
          {rename.isError && (
            <p className="field-error" role="alert">
              {rename.error.message}
            </p>
          )}
        </form>
      </li>
    );
  }

  if (mode === "delete") {
    return (
      <li className="list-row">
        <div className="confirm-inline" role="alertdialog" aria-label={`Delete ${list.name}`}>
          <span>
            Delete the list “{list.name}”? Its words stay in your glossary.
          </span>
          <button
            type="button"
            className="btn danger small"
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
            autoFocus
          >
            {remove.isPending ? "Deleting…" : "Delete"}
          </button>
          <button
            type="button"
            className="btn secondary small"
            disabled={remove.isPending}
            onClick={backToView}
          >
            Cancel
          </button>
          {remove.isError && (
            <p className="field-error" role="alert">
              Couldn't delete the list. Try again.
            </p>
          )}
        </div>
      </li>
    );
  }

  return (
    <li className="list-row">
      <Link to={`/glossary/lists/${list.id}`} className="word-link list-name">
        {list.name}
      </Link>
      <span className="list-count">{wordCount(list.word_count)}</span>
      <span className="list-row-actions">
        <button
          type="button"
          className="btn secondary small"
          aria-label={`Rename ${list.name}`}
          ref={(element) => {
            if (element && focusRename.current) {
              focusRename.current = false;
              element.focus();
            }
          }}
          onClick={() => {
            setName(list.name);
            setMode("rename");
          }}
        >
          Rename
        </button>
        <button
          type="button"
          className="icon-button danger-hover"
          aria-label={`Delete ${list.name}`}
          title="Delete list"
          onClick={() => setMode("delete")}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className="icon-stroke">
            <path d="M3 6h18M19 6v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M10 11v6M14 11v6" />
          </svg>
        </button>
      </span>
    </li>
  );
}

export function ListsPage() {
  const { user } = useAuth();
  const userId = user?.id ?? "";

  const { data, error, isPending } = useQuery({
    queryKey: wordListKeys.all(userId),
    queryFn: getLists,
    enabled: Boolean(user),
  });

  return (
    <section className="glossary-page">
      <h1 className="visually-hidden">Lists</h1>
      <GlossaryTabs />

      <div className="panel table-panel">
        <div className="table-toolbar">
          <NewListForm />
        </div>

        {error ? (
          <p className="table-message error" role="alert">
            {error.message}
          </p>
        ) : isPending ? (
          <p className="table-message">Loading…</p>
        ) : data.length === 0 ? (
          <p className="table-message">
            No lists yet. Create one above, then add words from a word's Organise box or by
            selecting words in <Link to="/glossary">Words</Link>.
          </p>
        ) : (
          <ul className="lists-list">
            {data.map((list) => (
              <ListRow key={list.id} list={list} />
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

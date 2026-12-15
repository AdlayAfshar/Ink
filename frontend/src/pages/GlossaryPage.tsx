import { useEffect, useRef, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearchParams } from "react-router";

import { ApiError } from "../api/client";
import {
  deleteWord,
  formatDate,
  GLOSSARY_KEY,
  GLOSSARY_PAGE_SIZE,
  glossaryKeys,
  listWords,
  statusLabel,
} from "../api/glossary";
import { useAuth } from "../auth/useAuth";
import { AddToListMenu } from "../components/AddToListMenu";
import { GlossaryTabs } from "../components/GlossaryTabs";
import { useFeedback } from "../feedback/FeedbackContext";

const SEARCH_DELAY_MS = 300;

function readPage(value: string | null): number {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

function SelectionMenu({
  onSelectWords,
  onSelectAll,
  onSelectNone,
}: {
  onSelectWords: () => void;
  onSelectAll: () => void;
  onSelectNone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return;
    }

    function close(event: MouseEvent) {
      if (!ref.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  function choose(action: () => void) {
    setOpen(false);
    action();
  }

  return (
    <div
      className="row-menu selection-menu"
      ref={ref}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        className="icon-button small-caret"
        aria-label="Selection options"
        title="Selection options"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        ⌄
      </button>
      {open && (
        <div className="menu left" role="menu">
          <button type="button" role="menuitem" onClick={() => choose(onSelectWords)}>
            Select words
          </button>
          <button type="button" role="menuitem" onClick={() => choose(onSelectAll)}>
            All on this page
          </button>
          <button type="button" role="menuitem" onClick={() => choose(onSelectNone)}>
            None
          </button>
        </div>
      )}
    </div>
  );
}

export function GlossaryPage() {
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const { showToast } = useFeedback();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const q = searchParams.get("q") ?? "";
  const page = readPage(searchParams.get("page"));

  const [searchText, setSearchText] = useState(q);
  const [previousQ, setPreviousQ] = useState(q);
  // Row checkboxes only show while selecting, as in the prototype.
  const [selectionMode, setSelectionMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirming, setConfirming] = useState<string[] | null>(null);

  // Keep the box in step when the URL changes from outside (back button),
  // without undoing what the user is in the middle of typing.
  if (q !== previousQ) {
    setPreviousQ(q);

    if (q !== searchText.trim()) {
      setSearchText(q);
    }
  }

  // Search once the user stops typing, starting again at page 1.
  useEffect(() => {
    const trimmed = searchText.trim();

    if (trimmed === q) {
      return;
    }

    const timer = window.setTimeout(() => {
      setSearchParams(trimmed ? { q: trimmed } : {}, { replace: true });
    }, SEARCH_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [searchText, q, setSearchParams]);

  const { data, error, isPending, isPlaceholderData } = useQuery({
    queryKey: glossaryKeys.list(userId, q, page),
    queryFn: () => listWords(q, page),
    enabled: Boolean(user),
    placeholderData: keepPreviousData,
  });

  const items = data?.items ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / GLOSSARY_PAGE_SIZE)) : 1;
  const pageIsPastEnd = Boolean(data) && !isPlaceholderData && page > totalPages;

  // After deleting the last words on the last page, step back to a real page.
  useEffect(() => {
    if (pageIsPastEnd) {
      setSearchParams(
        (params) => {
          const next = new URLSearchParams(params);

          if (totalPages > 1) {
            next.set("page", String(totalPages));
          } else {
            next.delete("page");
          }

          return next;
        },
        { replace: true },
      );
    }
  }, [pageIsPastEnd, totalPages, setSearchParams]);

  // Only words on this page can stay selected.
  const visibleSelected = items.filter((item) => selected.has(item.id));
  const allSelected = items.length > 0 && visibleSelected.length === items.length;

  function goToPage(nextPage: number) {
    const params: Record<string, string> = {};

    if (q) {
      params.q = q;
    }

    if (nextPage > 1) {
      params.page = String(nextPage);
    }

    setSelected(new Set());
    setConfirming(null);
    setSearchParams(params);
  }

  function toggleRow(id: string) {
    setConfirming(null);
    setSelected((current) => {
      const next = new Set(current);

      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }

      return next;
    });
  }

  // The first click only starts selecting, with nothing ticked; after that
  // the box selects or clears the whole page.
  function toggleAll() {
    setConfirming(null);

    if (!selectionMode) {
      setSelectionMode(true);
      return;
    }

    setSelected(allSelected ? new Set() : new Set(items.map((item) => item.id)));
  }

  function selectAllOnPage() {
    setConfirming(null);
    setSelectionMode(true);
    setSelected(new Set(items.map((item) => item.id)));
  }

  function stopSelecting() {
    setConfirming(null);
    setSelectionMode(false);
    setSelected(new Set());
  }

  const deleteMutation = useMutation({
    mutationFn: async (ids: string[]) => {
      // One DELETE per word; a word already gone counts as deleted.
      const results = await Promise.allSettled(
        ids.map((id) =>
          deleteWord(id).catch((error: unknown) => {
            if (error instanceof ApiError && error.status === 404) {
              return;
            }

            throw error;
          }),
        ),
      );

      return {
        deleted: results.filter((result) => result.status === "fulfilled").length,
        failed: results.filter((result) => result.status === "rejected").length,
      };
    },
    onSuccess: ({ deleted, failed }) => {
      setSelected(new Set());
      setSelectionMode(false);
      setConfirming(null);
      void queryClient.invalidateQueries({ queryKey: GLOSSARY_KEY });
      // Stars on the search page must go back to empty.
      void queryClient.invalidateQueries({ queryKey: ["dictionary"] });

      const message = `${deleted} ${deleted === 1 ? "word" : "words"} deleted.`;
      showToast(failed ? `${message} ${failed} could not be deleted.` : message);
    },
  });

  const pendingCount = confirming?.length ?? 0;
  const toolbarActive = selectionMode || confirming !== null;

  return (
    <section className="glossary-page">
      <h1 className="visually-hidden">Words</h1>
      <GlossaryTabs />

      <div className="glossary-controls">
        <div className="search-box compact">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" className="icon-stroke">
            <circle cx="11" cy="11" r="7.5" />
            <path d="m20.5 20.5-4.3-4.3" />
          </svg>
          <input
            type="search"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Search your words..."
            aria-label="Search your words"
          />
        </div>
      </div>

      <div className="panel table-panel">
        <div className={`table-toolbar${toolbarActive ? " active" : ""}`}>
          <input
            type="checkbox"
            className="select-checkbox"
            aria-label="Select all words on this page"
            checked={allSelected}
            ref={(element) => {
              if (element) {
                element.indeterminate = visibleSelected.length > 0 && !allSelected;
              }
            }}
            disabled={items.length === 0}
            onChange={toggleAll}
          />
          <SelectionMenu
            onSelectWords={() => setSelectionMode(true)}
            onSelectAll={selectAllOnPage}
            onSelectNone={stopSelecting}
          />

          {confirming ? (
            <div className="confirm-inline" role="alertdialog" aria-label="Confirm delete">
              <span>
                Delete {pendingCount} {pendingCount === 1 ? "word" : "words"} and their notes?
              </span>
              <button
                type="button"
                className="btn danger small"
                disabled={deleteMutation.isPending}
                onClick={() => deleteMutation.mutate(confirming)}
              >
                {deleteMutation.isPending ? "Deleting…" : "Delete"}
              </button>
              <button
                type="button"
                className="btn secondary small"
                disabled={deleteMutation.isPending}
                onClick={() => setConfirming(null)}
              >
                Cancel
              </button>
            </div>
          ) : selectionMode ? (
            <div className="bulk-actions">
              <span className="bulk-count">{visibleSelected.length} selected</span>
              <AddToListMenu
                words={visibleSelected}
                onDone={stopSelecting}
              />
              <button
                type="button"
                className="icon-button danger-hover"
                aria-label="Delete selected words"
                title="Delete selected words"
                disabled={visibleSelected.length === 0}
                onClick={() => setConfirming(visibleSelected.map((item) => item.id))}
              >
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" className="icon-stroke">
                  <path d="M3 6h18M19 6v14a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V6M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M10 11v6M14 11v6" />
                </svg>
              </button>
              <button type="button" className="bulk-cancel" onClick={stopSelecting}>
                Cancel
              </button>
            </div>
          ) : null}

          {data && data.total > 0 && (
            <nav className="pagination" aria-label="Word pages">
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
                disabled={page >= totalPages || isPlaceholderData}
                onClick={() => goToPage(page + 1)}
              >
                ›
              </button>
            </nav>
          )}
        </div>

        {deleteMutation.isError && (
          <p className="table-message error" role="alert">
            Couldn't delete. Try again.
          </p>
        )}

        {error ? (
          <p className="table-message error" role="alert">
            {error.message}
          </p>
        ) : isPending ? (
          <p className="table-message">Loading…</p>
        ) : items.length === 0 ? (
          <p className="table-message">
            {q ? (
              <>No saved words match “{q}”.</>
            ) : (
              <>
                No saved words yet. <Link to="/">Search for a word</Link> and click the star to
                save it.
              </>
            )}
          </p>
        ) : (
          <div className="table-scroll">
            <table className={`glossary-table${isPlaceholderData ? " is-loading" : ""}`}>
              <thead>
                <tr>
                  {selectionMode && (
                    <th className="select-cell">
                      <span className="visually-hidden">Select</span>
                    </th>
                  )}
                  <th>Word</th>
                  <th>Definition</th>
                  <th>Status</th>
                  <th className="saved-cell">Saved</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => {
                  const checked = selected.has(item.id);
                  // While selecting, a click anywhere on the row selects it
                  // instead of opening the word.
                  const open = () =>
                    selectionMode
                      ? toggleRow(item.id)
                      : navigate(`/glossary/${item.id}`, { state: { q, page } });

                  return (
                    <tr key={item.id} className={checked ? "checked" : ""} onClick={open}>
                      {selectionMode && (
                        <td className="select-cell" onClick={(event) => event.stopPropagation()}>
                          <input
                            type="checkbox"
                            className="select-checkbox"
                            aria-label={`Select ${item.word}`}
                            checked={checked}
                            onChange={() => toggleRow(item.id)}
                          />
                        </td>
                      )}
                      <td>
                        <Link
                          to={`/glossary/${item.id}`}
                          state={{ q, page }}
                          className="word-link"
                          onClick={(event) => {
                            event.stopPropagation();

                            if (selectionMode) {
                              event.preventDefault();
                              toggleRow(item.id);
                            }
                          }}
                        >
                          {item.word}
                        </Link>
                      </td>
                      <td className="short-definition" title={item.short_definition ?? undefined}>
                        {item.short_definition ?? "—"}
                      </td>
                      <td>
                        <span className={`status-badge status-${item.learning_status}`}>
                          {statusLabel(item.learning_status)}
                        </span>
                      </td>
                      <td className="nowrap saved-cell">{formatDate(item.saved_at)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </section>
  );
}

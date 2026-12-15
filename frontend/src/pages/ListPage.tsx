import { useEffect } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams, useSearchParams } from "react-router";

import { ApiError } from "../api/client";
import { GLOSSARY_PAGE_SIZE } from "../api/glossary";
import {
  getLists,
  listWordsInList,
  refreshListData,
  removeWordFromList,
  wordListKeys,
} from "../api/lists";
import { useAuth } from "../auth/useAuth";
import { GlossaryTabs } from "../components/GlossaryTabs";
import { useFeedback } from "../feedback/FeedbackContext";

function readPage(value: string | null): number {
  const page = Number(value);
  return Number.isInteger(page) && page > 0 ? page : 1;
}

export function ListPage() {
  const { listId = "" } = useParams();
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const queryClient = useQueryClient();
  const { showToast } = useFeedback();
  const [searchParams, setSearchParams] = useSearchParams();
  const page = readPage(searchParams.get("page"));

  // There is no "get one list" endpoint; the name comes from all lists.
  const lists = useQuery({
    queryKey: wordListKeys.all(userId),
    queryFn: getLists,
    enabled: Boolean(user),
  });
  const list = lists.data?.find((item) => item.id === listId);

  const words = useQuery({
    queryKey: wordListKeys.words(userId, listId, page),
    queryFn: () => listWordsInList(listId, page),
    enabled: Boolean(user && listId),
    placeholderData: keepPreviousData,
    retry: false,
  });

  const remove = useMutation({
    mutationFn: ({ id }: { id: string; word: string }) => removeWordFromList(listId, id),
    onSuccess: (_, { word }) => showToast(`Removed ${word} from ${list?.name ?? "the list"}.`),
    onSettled: () => refreshListData(queryClient, userId),
  });

  const items = words.data?.items ?? [];
  const total = words.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / GLOSSARY_PAGE_SIZE));
  const pageIsPastEnd = Boolean(words.data) && !words.isPlaceholderData && page > totalPages;

  // After removing the last words on the last page, step back to a real page.
  useEffect(() => {
    if (pageIsPastEnd) {
      setSearchParams(totalPages > 1 ? { page: String(totalPages) } : {}, { replace: true });
    }
  }, [pageIsPastEnd, totalPages, setSearchParams]);

  function goToPage(nextPage: number) {
    setSearchParams(nextPage > 1 ? { page: String(nextPage) } : {});
  }

  const notFound =
    (words.error instanceof ApiError && words.error.status === 404) ||
    (lists.isSuccess && !list);

  let body: React.ReactNode;

  if (notFound) {
    body = (
      <div className="message-card">
        <h1>List not found</h1>
        <p className="muted">
          It may have been deleted. <Link to="/glossary/lists">See all lists</Link>
        </p>
      </div>
    );
  } else if (words.error) {
    body = (
      <p className="table-message error" role="alert">
        {words.error.message}
      </p>
    );
  } else if (words.isPending) {
    body = <p className="table-message">Loading…</p>;
  } else if (items.length === 0) {
    body = (
      <p className="table-message">
        No words in this list yet. Add words from a word's Organise box or by selecting words
        in <Link to="/glossary">Words</Link>.
      </p>
    );
  } else {
    body = (
      <ul className={`lists-list${words.isPlaceholderData ? " is-loading" : ""}`}>
        {items.map((item) => (
          <li key={item.id} className="list-row">
            <Link to={`/glossary/${item.id}`} className="word-link list-name">
              {item.word}
            </Link>
            <span className="short-definition list-definition" title={item.short_definition ?? undefined}>
              {item.short_definition ?? "—"}
            </span>
            <span className="list-row-actions">
              <button
                type="button"
                className="btn secondary small"
                aria-label={`Remove ${item.word} from list`}
                disabled={remove.isPending}
                onClick={() => remove.mutate({ id: item.id, word: item.word })}
              >
                Remove from list
              </button>
            </span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <section className="glossary-page">
      <GlossaryTabs />

      <div className="panel table-panel">
        {!notFound && (
          <div className="table-toolbar list-page-toolbar">
            <Link to="/glossary/lists" className="icon-button" aria-label="All lists" title="All lists">
              ‹
            </Link>
            <h1 className="list-title">{list?.name ?? "…"}</h1>
            {words.data && (
              <span className="bulk-count">
                {total} {total === 1 ? "word" : "words"}
              </span>
            )}

            {total > 0 && (
              <nav className="pagination" aria-label="List pages">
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
        )}

        {remove.isError && (
          <p className="table-message error" role="alert">
            Couldn't remove the word. Try again.
          </p>
        )}

        {body}
      </div>
    </section>
  );
}

import { useState, type CSSProperties } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useParams } from "react-router";

import { ApiError } from "../api/client";
import { dictionaryKey, lookupDictionary } from "../api/dictionary";
import { getWord, glossaryKeys, listWords } from "../api/glossary";
import { getLists, listWordsInList, wordListKeys } from "../api/lists";
import { useAuth } from "../auth/useAuth";
import { ListPreview } from "../components/ListPreview";
import { GlossaryTabs } from "../components/GlossaryTabs";
import { WordView } from "../components/WordView";

type ListPosition = { q?: string; page?: number } | null;

/**
 * A saved word's page. Opened from Words (`/glossary/:id`) the side list is
 * the glossary page the user came from; opened from a list
 * (`/glossary/lists/:listId/words/:id`) it is that list's words, as in the
 * prototype.
 */
export function GlossaryDetailPage() {
  const { id = "", listId } = useParams();
  const { user } = useAuth();
  const userId = user?.id ?? "";
  const navigate = useNavigate();
  const location = useLocation();
  // The list page the user came from, so the side list matches it.
  const position = (location.state as ListPosition) ?? {};
  const listQ = position.q ?? "";
  const listPage = position.page ?? 1;

  // After un-starring here the saved word is gone, but the page stays on
  // this word until the user leaves it.
  const [detached, setDetached] = useState(false);
  const [wordText, setWordText] = useState<string | null>(null);
  const [lastId, setLastId] = useState(id);

  // Opening another word starts fresh.
  if (id !== lastId) {
    setLastId(id);
    setDetached(false);
  }

  const {
    data: userWord,
    error,
  } = useQuery({
    queryKey: glossaryKeys.word(userId, id),
    queryFn: () => getWord(id),
    enabled: Boolean(user && id) && !detached,
    retry: false,
  });

  if (userWord && userWord.id === id && userWord.word !== wordText) {
    setWordText(userWord.word);
  }

  const word = wordText ?? "";
  const key = dictionaryKey(user?.id, word);
  const dictionary = useQuery({
    queryKey: key,
    queryFn: () => lookupDictionary(word),
    enabled: Boolean(word),
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  const list = useQuery({
    queryKey: listId
      ? wordListKeys.words(userId, listId, listPage)
      : glossaryKeys.list(userId, listQ, listPage),
    queryFn: () => (listId ? listWordsInList(listId, listPage) : listWords(listQ, listPage)),
    enabled: Boolean(user),
  });

  // The list's name, for the side list's heading.
  const wordLists = useQuery({
    queryKey: wordListKeys.all(userId),
    queryFn: getLists,
    enabled: Boolean(user && listId),
  });
  const openList = wordLists.data?.find((item) => item.id === listId);
  const listName = openList?.name;
  const listCount = openList?.word_count;
  // Shortest names first: they sit on the nearest pages, so the stack reads
  // cleanly from the band outwards.
  const otherLists = (wordLists.data ?? [])
    .filter((item) => item.id !== listId)
    .sort((a, b) => a.name.length - b.name.length);
  // The tab under the pointer: its words show underneath.
  const [peek, setPeek] = useState<string | null>(null);
  const peekList = otherLists.find((item) => item.id === peek);

  const params = new URLSearchParams({
    ...(listQ && !listId ? { q: listQ } : {}),
    ...(listPage > 1 ? { page: String(listPage) } : {}),
  });
  const base = listId ? `/glossary/lists/${listId}` : "/glossary";
  const backTo = `${base}${params.size ? `?${params}` : ""}`;
  const wordPath = (wordId: string) =>
    listId ? `/glossary/lists/${listId}/words/${wordId}` : `/glossary/${wordId}`;

  function handleSavedIdChange(userWordId: string | null) {
    if (userWordId === null) {
      setDetached(true);
      return;
    }

    setDetached(false);

    if (userWordId !== id) {
      navigate(wordPath(userWordId), { replace: true, state: location.state });
    }
  }

  const notFound = error instanceof ApiError && error.status === 404;

  let main: React.ReactNode;

  if (error && !detached) {
    main = (
      <div className="panel message-card">
        <h1>{notFound ? "Word not found" : "Something went wrong"}</h1>
        <p className="muted">
          {notFound
            ? "This word is not in your glossary."
            : "We couldn't load this word. Please try again."}
        </p>
      </div>
    );
  } else if (dictionary.data) {
    main = (
      <WordView
        key={dictionary.data.word}
        entry={dictionary.data}
        dictionaryKey={key}
        onSavedIdChange={handleSavedIdChange}
        showStatus
      />
    );
  } else if (dictionary.error) {
    main = (
      <div className="panel message-card" role="alert">
        Meanings are unavailable right now. Please try again.
      </div>
    );
  } else {
    main = <div className="panel message-card">Loading…</div>;
  }

  return (
    <section className="word-page">
      {listId && <GlossaryTabs />}
      {/* The open list's name runs across the top, over both columns, so
          even a long name has room. */}
      {listId && (
        <div
          className="list-book"
          style={
            {
              "--pages": otherLists.length,
              // Many lists: smaller names so every row still fits.
              "--page-font": otherLists.length > 12 ? "10px" : otherLists.length > 6 ? "11px" : "12px",
            } as CSSProperties
          }
        >
        <div className="word-list-head">
          <div className="word-list-title">
            <Link to={backTo} className="word-list-heading" title={`Back to ${listName ?? "the list"}`}>
              {listName ?? "List"}
            </Link>
            {listCount !== undefined && (
              <span className="word-list-count">
                {listCount} {listCount === 1 ? "word" : "words"}
              </span>
            )}
            {openList?.description && (
              <p className="list-detail-description">{openList.description}</p>
            )}
          </div>
        </div>
        {/* The other lists are the pages under this one, like a book: each
            peeks out on its right with its name. Pointing at one shows its words;
            clicking opens it. */}
        {otherLists.length > 0 && (
          <nav className="list-pages" aria-label="Other lists" onMouseLeave={() => setPeek(null)}>
            {otherLists
              .map((other, index) => (
                <Link
                  key={other.id}
                  to={`/glossary/lists/${other.id}`}
                  className="list-page"
                  // Page i lies under the pages before it and sticks out one
                  // step further right; its name sits on row i.
                  style={{ "--i": index } as CSSProperties}
                  aria-label={`Open ${other.name}`}
                  onMouseEnter={() => setPeek(other.id)}
                  onFocus={() => setPeek(other.id)}
                >
                  <span className="list-page-name">{other.name}</span>
                </Link>
              ))}
              {/* The hovered list's words float over everything, just under
                  its name. */}
              {peekList && (
                <div
                  className="list-page-peek"
                  style={{ "--i": otherLists.indexOf(peekList) } as CSSProperties}
                >
                  <ListPreview
                    list={peekList}
                    top={0}
                    selectedIds={new Set(id ? [id] : [])}
                    side="below"
                  />
                </div>
              )}
          </nav>
        )}
        </div>
      )}
      <div className="word-page-grid">
        <nav className="panel word-list" aria-label={listName ?? "Saved words"}>
          {list.data?.items.length ? (
            <ul>
              {list.data.items.map((item) => (
                <li key={item.id}>
                  <Link
                    // Clicking the open word again closes it and goes back to the list.
                    to={item.id === id && !detached ? backTo : wordPath(item.id)}
                    title={
                      item.id === id && !detached
                        ? listId
                          ? "Back to the list"
                          : "Back to all words"
                        : undefined
                    }
                    state={location.state}
                    replace
                    aria-current={item.id === id && !detached ? "page" : undefined}
                    className={item.id === id && !detached ? "current" : ""}
                  >
                    {item.word}
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">{list.isPending ? "Loading…" : listId ? "No words in this list." : "No saved words."}</p>
          )}
        </nav>

        <div className="word-page-main">{main}</div>
      </div>
    </section>
  );
}

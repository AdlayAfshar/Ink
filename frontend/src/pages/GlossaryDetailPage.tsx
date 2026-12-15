import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useLocation, useNavigate, useParams } from "react-router";

import { ApiError } from "../api/client";
import { dictionaryKey, lookupDictionary } from "../api/dictionary";
import { getWord, glossaryKeys, listWords } from "../api/glossary";
import { useAuth } from "../auth/useAuth";
import { WordView } from "../components/WordView";

type ListPosition = { q?: string; page?: number } | null;

export function GlossaryDetailPage() {
  const { id = "" } = useParams();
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
    queryKey: glossaryKeys.list(userId, listQ, listPage),
    queryFn: () => listWords(listQ, listPage),
    enabled: Boolean(user),
  });

  const backTo = `/glossary${listQ || listPage > 1 ? `?${new URLSearchParams({
    ...(listQ ? { q: listQ } : {}),
    ...(listPage > 1 ? { page: String(listPage) } : {}),
  })}` : ""}`;

  function handleSavedIdChange(userWordId: string | null) {
    if (userWordId === null) {
      setDetached(true);
      return;
    }

    setDetached(false);

    if (userWordId !== id) {
      navigate(`/glossary/${userWordId}`, { replace: true, state: location.state });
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
      <div className="word-page-grid">
        <nav className="panel word-list" aria-label="Saved words">
          {list.data?.items.length ? (
            <ul>
              {list.data.items.map((item) => (
                <li key={item.id}>
                  <Link
                    // Clicking the open word again closes it and goes back to the list.
                    to={item.id === id && !detached ? backTo : `/glossary/${item.id}`}
                    title={item.id === id && !detached ? "Back to all words" : undefined}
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
            <p className="muted">{list.isPending ? "Loading…" : "No saved words."}</p>
          )}
        </nav>

        <div className="word-page-main">{main}</div>
      </div>
    </section>
  );
}

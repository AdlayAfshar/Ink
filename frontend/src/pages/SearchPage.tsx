import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router";

import { dictionaryKey, lookupDictionary } from "../api/dictionary";
import { useAuth } from "../auth/useAuth";
import { WordView } from "../components/WordView";
import { useSearchHistory } from "../hooks/useSearchHistory";

function SearchIcon({ size = 24 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className="icon-stroke">
      <circle cx="11" cy="11" r="7.5" />
      <path d="m20.5 20.5-4.3-4.3" />
    </svg>
  );
}

export function SearchPage() {
  const { user, status } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const query = (searchParams.get("q") ?? "").trim();
  const [text, setText] = useState(query);
  const [lastQuery, setLastQuery] = useState(query);
  const history = useSearchHistory(user?.id ?? null);

  // Keep the box in step with the URL (history clicks, back button).
  if (query !== lastQuery) {
    setLastQuery(query);
    setText(query);
  }

  const key = dictionaryKey(user?.id, query);
  const {
    data: entry,
    error,
    isFetching,
  } = useQuery({
    queryKey: key,
    queryFn: () => lookupDictionary(query),
    // Wait until we know who is signed in, so the star is right first time.
    enabled: Boolean(query) && status !== "loading",
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  function open(word: string) {
    setSearchParams({ q: word });
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const word = text.trim();

    if (!word) {
      return;
    }

    history.add(word);
    open(word);
  }

  const form = (
    <form className={`search-form${query ? "" : " large"}`} onSubmit={handleSubmit} role="search">
      <div className="search-box">
        <SearchIcon size={22} />
        <input
          type="text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Search a word…"
          aria-label="Search a word"
          maxLength={255}
          autoComplete="off"
        />
        {text && (
          <button
            type="button"
            className="clear-search"
            aria-label="Clear search"
            title="Clear search"
            onClick={() => {
              // Clearing the box also clears the result: back to the start screen.
              setText("");
              setSearchParams({});
            }}
          >
            ×
          </button>
        )}
      </div>
      <button type="submit" className="search-submit" aria-label="Search" disabled={!text.trim()}>
        <SearchIcon />
      </button>
    </form>
  );

  if (!query) {
    return (
      <section className="search-start">
        <div className="welcome-mark" aria-hidden="true">
          <SearchIcon size={34} />
        </div>
        <h1>What word is on your mind?</h1>
        {form}

        <div className="recent-searches">
          <h2>Recent searches</h2>
          {history.items.length > 0 ? (
            <ul className="recent-chips">
              {history.items.map((word) => (
                <li key={word} className="recent-chip">
                  <button type="button" onClick={() => open(word)}>
                    {word}
                  </button>
                  <button
                    type="button"
                    className="remove"
                    aria-label={`Remove ${word} from history`}
                    title="Remove from history"
                    onClick={() => history.remove(word)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">No recent searches.</p>
          )}
        </div>
      </section>
    );
  }

  const historyPanel = (
    <aside className="panel history-panel" aria-label="Search history">
      <h2>History</h2>
      {history.items.length > 0 ? (
        <ul className="history-list">
          {history.items.map((word) => {
            const current = word.toLowerCase() === query.toLowerCase();

            return (
              <li key={word} className={`history-item${current ? " selected" : ""}`}>
                <button
                  type="button"
                  className="history-word"
                  aria-current={current ? "true" : undefined}
                  onClick={() => open(word)}
                >
                  {word}
                </button>
                <button
                  type="button"
                  className="remove"
                  aria-label={`Remove ${word} from history`}
                  title="Remove from history"
                  onClick={() => history.remove(word)}
                >
                  ×
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="muted">No search history yet.</p>
      )}
    </aside>
  );

  return (
    <section className="search-results">
      {form}

      {entry ? (
        <WordView key={entry.word} entry={entry} dictionaryKey={key} side={historyPanel} />
      ) : (
        <div className="lookup-grid">
          <div className="lookup-main">
            {error && (
              <div className="panel message-card" role="alert">
                {error.message}
              </div>
            )}
            {!error && isFetching && <div className="panel message-card">Searching…</div>}
          </div>
          {historyPanel}
        </div>
      )}
    </section>
  );
}

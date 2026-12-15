import { useState } from "react";

import type { DictionaryEntry } from "../api/dictionary";

type Tab = "all" | "meanings" | "examples" | "related" | "notes";

type WordCardProps = {
  entry: DictionaryEntry;
  // The save star, shown top right next to the word.
  star: React.ReactNode;
  // The Notes editor, or null when the word has no Notes tab.
  notes: React.ReactNode | null;
};

function isPlayableAudioUrl(url: string | null): url is string {
  if (!url) {
    return false;
  }

  try {
    const { protocol } = new URL(url);
    return protocol === "https:" || protocol === "http:";
  } catch {
    return false;
  }
}

// How many meanings the All tab shows. The Meanings tab shows every one.
const MAIN_MEANINGS = 5;
// The same for examples.
const MAIN_EXAMPLES = 5;

/**
 * Picks the main meanings: the dictionary lists the main sense of each part
 * of speech first, so take the first meaning of every part of speech, then
 * the second of each, and so on. Returns their positions in the full list.
 */
function pickMainMeanings(
  partsOfSpeech: (string | null)[],
  count: number,
): Set<number> {
  const groups = new Map<string, number[]>();

  partsOfSpeech.forEach((part, index) => {
    const key = part ?? "";
    groups.set(key, [...(groups.get(key) ?? []), index]);
  });

  const picked = new Set<number>();

  for (
    let round = 0;
    picked.size < Math.min(count, partsOfSpeech.length);
    round += 1
  ) {
    for (const indexes of groups.values()) {
      if (round < indexes.length && picked.size < count) {
        picked.add(indexes[round]);
      }
    }
  }

  return picked;
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

export function WordCard({ entry, star, notes }: WordCardProps) {
  const [activeTab, setActiveTab] = useState<Tab>("all");
  const [audioFailed, setAudioFailed] = useState(false);

  const meanings = entry.definitions;
  const mainMeanings = pickMainMeanings(
    meanings.map((meaning) => meaning.part_of_speech),
    MAIN_MEANINGS,
  );
  // Positions of the main meanings, in list order, for numbering the All tab.
  const mainOrder = [...mainMeanings].sort((a, b) => a - b);
  const examples = unique(
    meanings
      .map((meaning) => meaning.example)
      .filter((example): example is string => Boolean(example)),
  );
  // The All tab shows the main meanings' examples first, then others, up to
  // MAIN_EXAMPLES; the Examples tab shows them all.
  const mainExamples = unique([
    ...mainOrder.map((index) => meanings[index].example),
    ...examples,
  ].filter((example): example is string => Boolean(example))).slice(0, MAIN_EXAMPLES);
  const synonyms = unique(meanings.flatMap((meaning) => meaning.synonyms));
  const antonyms = unique(meanings.flatMap((meaning) => meaning.antonyms));

  // A tab with no data is hidden.
  const tabs: { id: Tab; label: string }[] = [{ id: "all", label: "All" }];

  if (meanings.length > 0) {
    tabs.push({ id: "meanings", label: `Meanings (${meanings.length})` });
  }

  if (examples.length > 0) {
    tabs.push({ id: "examples", label: `Examples (${examples.length})` });
  }

  if (synonyms.length > 0 || antonyms.length > 0) {
    tabs.push({ id: "related", label: "Related" });
  }

  if (notes) {
    tabs.push({ id: "notes", label: "Notes" });
  }

  // If the open tab disappears (Notes after leaving), fall back to All.
  const tab = tabs.some((item) => item.id === activeTab) ? activeTab : "all";
  const showAll = tab === "all";

  const canPlay = isPlayableAudioUrl(entry.audio_url) && !audioFailed;

  function playAudio() {
    if (!entry.audio_url) {
      return;
    }

    new Audio(entry.audio_url).play().catch(() => setAudioFailed(true));
  }

  function section(id: Tab, title: string, content: React.ReactNode) {
    if (!showAll && tab !== id) {
      return null;
    }

    return (
      <section className="word-section" aria-label={title}>
        {showAll && <h3>{title}</h3>}
        {content}
      </section>
    );
  }

  return (
    <article className="word-card">
      <div className="word-heading">
        <div>
          <h2 className="word-title">{entry.word}</h2>
          {(entry.phonetic || canPlay) && (
            <div className="pronunciation">
              {entry.phonetic && <span>{entry.phonetic}</span>}
              {canPlay && (
                <button
                  type="button"
                  className="audio-button"
                  onClick={playAudio}
                  aria-label={`Play pronunciation of ${entry.word}`}
                  title="Play pronunciation"
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="18"
                    height="18"
                    aria-hidden="true"
                  >
                    <path d="M4 9v6h4l5 4V5L8 9z" />
                    <path d="M16.5 8.5a5 5 0 0 1 0 7" />
                  </svg>
                </button>
              )}
            </div>
          )}
        </div>
        {star}
      </div>

      <div className="word-tabs" role="tablist" aria-label="Word details">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={tab === item.id ? "active" : ""}
            onClick={() => setActiveTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="word-tab-panel" role="tabpanel">
        {meanings.length > 0 &&
          section(
            "meanings",
            "Meanings",
            <>
              <ol className="meaning-list">
                {meanings.map((meaning, index) => {
                  const main = mainMeanings.has(index);

                  // The All tab is a summary: only the main meanings.
                  if (showAll && !main) {
                    return null;
                  }

                  return (
                    <li
                      key={meaning.id ?? `${meaning.definition}-${index}`}
                      className={`meaning-item${main ? " is-main" : " is-minor"}`}
                    >
                      <span className="meaning-number" aria-hidden="true">
                        {showAll ? mainOrder.indexOf(index) + 1 : index + 1}
                      </span>
                      <div>
                        {meaning.part_of_speech && (
                          <span className="chip part">
                            {meaning.part_of_speech}
                          </span>
                        )}
                        <p className="meaning-text">{meaning.definition}</p>
                        {meaning.example && (
                          <p className="meaning-example">{meaning.example}</p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
              {showAll && meanings.length > mainMeanings.size && (
                <button
                  type="button"
                  className="link-button more-meanings"
                  onClick={() => setActiveTab("meanings")}
                >
                  See all {meanings.length} meanings
                </button>
              )}
            </>,
          )}

        {examples.length > 0 &&
          section(
            "examples",
            "Examples",
            <>
              <ol className="example-list">
                {(showAll ? mainExamples : examples).map((example) => (
                  <li key={example}>{example}</li>
                ))}
              </ol>
              {showAll && examples.length > mainExamples.length && (
                <button
                  type="button"
                  className="link-button more-meanings"
                  onClick={() => setActiveTab("examples")}
                >
                  See all {examples.length} examples
                </button>
              )}
            </>,
          )}

        {(synonyms.length > 0 || antonyms.length > 0) &&
          section(
            "related",
            "Related",
            <div className="related">
              {synonyms.length > 0 && (
                <div>
                  <h4>Synonyms</h4>
                  <div className="chip-row">
                    {synonyms.map((word) => (
                      <span key={word} className="chip blue">
                        {word}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {antonyms.length > 0 && (
                <div>
                  <h4>Antonyms</h4>
                  <div className="chip-row">
                    {antonyms.map((word) => (
                      <span key={word} className="chip rose">
                        {word}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>,
          )}

        {notes && section("notes", "Notes", notes)}
      </div>
    </article>
  );
}

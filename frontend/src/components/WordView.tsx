import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { ApiError } from "../api/client";
import { lookupDictionary, type DictionaryEntry } from "../api/dictionary";
import {
  addNote,
  deleteWord,
  getWord,
  glossaryKeys,
  LEARNING_STATUSES,
  saveWord,
  statusLabel,
  updateLearningStatus,
  updateNote,
  type LearningStatus,
  type UserWord,
} from "../api/glossary";
import { wordListKeys } from "../api/lists";
import { useAuth } from "../auth/useAuth";
import { NotesEditor } from "./NotesEditor";
import { OrganiseBox } from "./OrganiseBox";
import { SaveStar } from "./SaveStar";
import { WordCard } from "./WordCard";

type WordViewProps = {
  entry: DictionaryEntry;
  // The dictionary query holding `entry`; its user_word_id is kept in step.
  dictionaryKey: readonly unknown[];
  // Called when the word is saved again (new id) or removed (null).
  onSavedIdChange?: (userWordId: string | null) => void;
  // The word page shows a Status column next to the card.
  showStatus?: boolean;
  // The search page puts Notes in a small box beside the card, above this
  // side content (the history), instead of in a Notes tab.
  side?: React.ReactNode;
};

function isStatus(error: unknown, status: number): boolean {
  return error instanceof ApiError && error.status === status;
}

/**
 * A dictionary word with its save star, Notes tab and (optionally) status.
 *
 * Mount it with `key={entry.word}`: leaving the word resets everything kept
 * in memory, such as the note and status remembered after un-starring.
 */
export function WordView({
  entry,
  dictionaryKey,
  onSavedIdChange,
  showStatus = false,
  side,
}: WordViewProps) {
  const { user, status: authStatus } = useAuth();
  const queryClient = useQueryClient();
  const userId = user?.id ?? "";
  const signedIn = authStatus === "authenticated" && Boolean(user);

  const [savedId, setSavedId] = useState<string | null>(entry.user_word_id);
  const [lastEntryId, setLastEntryId] = useState(entry.user_word_id);
  // Set after un-starring on this page: what to restore if the star is
  // clicked again before the user leaves the word.
  const [snapshot, setSnapshot] = useState<{ status: LearningStatus } | null>(null);
  const [noteText, setNoteText] = useState("");
  const [noteLoadedFor, setNoteLoadedFor] = useState<string | null>(null);
  const [noteState, setNoteState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const inFlight = useRef(false);
  const noteChain = useRef<Promise<void>>(Promise.resolve());

  // The lookup can learn the real saved state later (another tab, a 409).
  if (entry.user_word_id !== lastEntryId) {
    setLastEntryId(entry.user_word_id);
    setSavedId(entry.user_word_id);
  }

  const wordKey = glossaryKeys.word(userId, savedId ?? "");
  const { data: userWord } = useQuery({
    queryKey: wordKey,
    queryFn: () => getWord(savedId ?? ""),
    enabled: signedIn && Boolean(savedId),
    retry: false,
  });

  // Show the saved note once the word has loaded.
  if (userWord && userWord.id === savedId && noteLoadedFor !== userWord.id) {
    setNoteLoadedFor(userWord.id);
    setNoteText(userWord.notes[0]?.note ?? "");
  }

  // The glossary table and the word lists (their counts) both change.
  function refreshLists() {
    return Promise.all([
      queryClient.invalidateQueries({ queryKey: glossaryKeys.lists(userId) }),
      queryClient.invalidateQueries({ queryKey: wordListKeys.all(userId) }),
    ]);
  }

  function setDictionarySavedId(userWordId: string | null) {
    queryClient.setQueryData<DictionaryEntry>(dictionaryKey, (current) =>
      current ? { ...current, user_word_id: userWordId } : current,
    );
  }

  const toggle = useMutation({
    mutationFn: async (): Promise<{ id: string | null; restored: boolean }> => {
      if (savedId) {
        try {
          await deleteWord(savedId);
        } catch (error) {
          // Already removed elsewhere: the outcome is the same.
          if (!isStatus(error, 404)) {
            throw error;
          }
        }

        return { id: null, restored: false };
      }

      let id: string | null;
      let created = true;

      try {
        id = (await saveWord(entry.word)).id;
      } catch (error) {
        // Already saved (another tab, a double request): treat as saved.
        if (!isStatus(error, 409)) {
          throw error;
        }

        created = false;
        const fresh = await queryClient.fetchQuery({
          queryKey: dictionaryKey,
          queryFn: () => lookupDictionary(entry.word),
          staleTime: 0,
        });
        id = fresh.user_word_id;
      }

      // Re-starring on the same page brings the note and status back.
      if (id && created && snapshot) {
        const note = noteText.trim();

        if (note) {
          await addNote(id, note);
        }

        if (snapshot.status !== "new") {
          await updateLearningStatus(id, snapshot.status);
        }
      }

      return { id, restored: created && Boolean(snapshot) };
    },
    onSettled: () => {
      inFlight.current = false;
    },
    onSuccess: ({ id }) => {
      if (id === null && savedId) {
        setSnapshot({ status: userWord?.learning_status ?? "new" });
        queryClient.removeQueries({ queryKey: wordKey, exact: true });
      } else {
        setSnapshot(null);
        // Reload the restored note from the server for the new id.
        setNoteLoadedFor(null);
      }

      setSavedId(id);
      setLastEntryId(id);
      setDictionarySavedId(id);
      void refreshLists();
      onSavedIdChange?.(id);
    },
  });

  function handleStarClick() {
    if (inFlight.current) {
      return;
    }

    inFlight.current = true;
    toggle.mutate();
  }

  // Notes: one textarea, saved after a pause in typing and on blur. Saves run
  // one after another so a fast typist never creates two notes.
  function persistNote(text: string) {
    if (!savedId) {
      return;
    }

    const id = savedId;
    const key = glossaryKeys.word(userId, id);

    noteChain.current = noteChain.current.then(async () => {
      const current = queryClient.getQueryData<UserWord>(key);
      const first = current?.notes[0];
      const trimmed = text.trim();

      if (!current || trimmed === (first?.note ?? "")) {
        return;
      }

      setNoteState("saving");

      try {
        let notes = current.notes;

        if (first) {
          const updated = await updateNote(id, first.id, trimmed);
          notes = updated ? [updated, ...notes.slice(1)] : notes.slice(1);
        } else {
          notes = [await addNote(id, trimmed)];
        }

        queryClient.setQueryData<UserWord>(key, (word) => (word ? { ...word, notes } : word));
        setNoteState("saved");
      } catch {
        setNoteState("error");
      }
    });
  }

  const statusMutation = useMutation({
    mutationFn: (status: LearningStatus) => updateLearningStatus(savedId ?? "", status),
    onSuccess: (updated) => {
      queryClient.setQueryData<UserWord>(wordKey, updated);
      void refreshLists();
    },
  });

  const showNotes = signedIn && (Boolean(savedId) || snapshot !== null);
  const currentStatus = userWord?.learning_status ?? snapshot?.status ?? "new";

  const notes = showNotes ? (
    <NotesEditor
      value={noteText}
      onChange={(text) => {
        setNoteText(text);
        setNoteState("idle");
      }}
      onSave={persistNote}
      saveState={savedId ? noteState : "idle"}
      hint={savedId ? null : "Star the word again to keep this note."}
    />
  ) : null;

  // Only for a saved word; a newly saved word is in no list until the user
  // picks one here.
  const organise =
    signedIn && savedId && userWord?.id === savedId ? (
      <OrganiseBox userWordId={savedId} word={entry.word} lists={userWord.lists} />
    ) : null;

  const card = (
    <WordCard
      entry={entry}
      notes={side === undefined ? notes : null}
      star={
        <SaveStar
          saved={Boolean(savedId)}
          signedIn={signedIn}
          pending={toggle.isPending}
          failed={toggle.isError}
          onClick={handleStarClick}
        />
      }
    />
  );

  if (side !== undefined) {
    return (
      <div className="lookup-grid">
        <div className="lookup-main">{card}</div>
        <div className="lookup-side">
          {notes && (
            <section className="notes-box" aria-label="Notes">
              <h2>Notes</h2>
              {notes}
            </section>
          )}
          {organise}
          {side}
        </div>
      </div>
    );
  }

  if (!showStatus) {
    return card;
  }

  return (
    <div className="word-page-body">
      {card}
      <aside className="word-side" aria-label="Word details">
        {organise}
        <section className="panel side-box" aria-label="Learning status">
          <label className="field">
            Status
            <select
              value={currentStatus}
              disabled={!savedId || statusMutation.isPending}
              onChange={(event) => statusMutation.mutate(event.target.value as LearningStatus)}
            >
              {LEARNING_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {statusLabel(status)}
                </option>
              ))}
            </select>
          </label>
          {statusMutation.isError && (
            <p className="field-error" role="alert">
              Couldn't change the status. Try again.
            </p>
          )}
        </section>
      </aside>
    </div>
  );
}

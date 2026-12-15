import { useEffect, useLayoutEffect, useRef } from "react";

const SAVE_DELAY_MS = 800;
const NOTE_MAX_LENGTH = 2000;

type NotesEditorProps = {
  value: string;
  onChange: (text: string) => void;
  // Called after a pause in typing, on blur, and when the editor goes away.
  onSave: (text: string) => void;
  saveState: "idle" | "saving" | "saved" | "error";
  hint: string | null;
};

export function NotesEditor({ value, onChange, onSave, saveState, hint }: NotesEditorProps) {
  const timer = useRef<number | undefined>(undefined);
  const dirty = useRef(false);
  const latest = useRef({ value, onSave });

  useLayoutEffect(() => {
    latest.current = { value, onSave };
  });

  function flush() {
    window.clearTimeout(timer.current);

    if (dirty.current) {
      dirty.current = false;
      latest.current.onSave(latest.current.value);
    }
  }

  // Leaving the word (or the page) still saves what was typed.
  useEffect(() => flush, []);

  return (
    <div className="notes-editor">
      <textarea
        value={value}
        maxLength={NOTE_MAX_LENGTH}
        rows={6}
        placeholder="Write a note..."
        aria-label="Notes"
        onChange={(event) => {
          onChange(event.target.value);
          dirty.current = true;
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(flush, SAVE_DELAY_MS);
        }}
        onBlur={flush}
      />
      <p className="notes-status" aria-live="polite">
        {hint ??
          (saveState === "saving"
            ? "Saving..."
            : saveState === "saved"
              ? "Saved"
              : saveState === "error"
                ? "Couldn't save the note. Keep typing to try again."
                : "")}
      </p>
    </div>
  );
}

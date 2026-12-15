import { useEffect, useState } from "react";

import { useFeedback } from "../feedback/FeedbackContext";

const TOOLTIP_MS = 3500;

type SaveStarProps = {
  saved: boolean;
  signedIn: boolean;
  pending: boolean;
  failed: boolean;
  onClick: () => void;
};

export function SaveStar({ saved, signedIn, pending, failed, onClick }: SaveStarProps) {
  const { nudgeLogin } = useFeedback();
  const [showLoginTip, setShowLoginTip] = useState(false);

  useEffect(() => {
    if (!showLoginTip) {
      return;
    }

    const timer = window.setTimeout(() => setShowLoginTip(false), TOOLTIP_MS);
    return () => window.clearTimeout(timer);
  }, [showLoginTip]);

  const label = !signedIn
    ? "Save to glossary (log in first)"
    : saved
      ? "Remove from glossary"
      : "Save to glossary";

  return (
    <div className="save-star-wrap">
      <button
        type="button"
        className={`save-star${saved ? " is-saved" : ""}`}
        aria-label={label}
        aria-pressed={signedIn ? saved : undefined}
        aria-describedby={showLoginTip ? "save-login-tip" : undefined}
        title={label}
        disabled={pending}
        onClick={() => {
          if (!signedIn) {
            setShowLoginTip(true);
            nudgeLogin();
            return;
          }

          onClick();
        }}
        onBlur={() => setShowLoginTip(false)}
      >
        <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
          <path d="M12 2.8l2.84 5.76 6.36.92-4.6 4.49 1.09 6.33L12 17.31l-5.69 2.99 1.09-6.33-4.6-4.49 6.36-.92L12 2.8z" />
        </svg>
      </button>

      {showLoginTip && (
        <span className="save-gate" id="save-login-tip" role="tooltip">
          Log in to save this word to your glossary.
        </span>
      )}

      {failed && signedIn && (
        <span className="save-star-error" role="alert">
          {saved ? "Couldn't remove it." : "Couldn't save it."} Try again.
        </span>
      )}
    </div>
  );
}

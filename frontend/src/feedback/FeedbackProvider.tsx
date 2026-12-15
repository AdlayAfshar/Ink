import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { FeedbackContext, type FeedbackContextValue } from "./FeedbackContext";

const TOAST_MS = 3200;

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<{ id: number; message: string } | null>(null);
  const [loginNudge, setLoginNudge] = useState(0);
  const timer = useRef<number | undefined>(undefined);

  const showToast = useCallback((message: string) => {
    window.clearTimeout(timer.current);
    setToast({ id: Date.now(), message });
    timer.current = window.setTimeout(() => setToast(null), TOAST_MS);
  }, []);

  const nudgeLogin = useCallback(() => setLoginNudge((count) => count + 1), []);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const value = useMemo<FeedbackContextValue>(
    () => ({ showToast, nudgeLogin, loginNudge }),
    [showToast, nudgeLogin, loginNudge],
  );

  return (
    <FeedbackContext.Provider value={value}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {toast && (
          <div key={toast.id} className="toast">
            {toast.message}
          </div>
        )}
      </div>
    </FeedbackContext.Provider>
  );
}

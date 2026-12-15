import { createContext, useContext } from "react";

export type FeedbackContextValue = {
  // A short message at the bottom of the screen that fades away.
  showToast: (message: string) => void;
  // Briefly makes the header "Log in | Sign up" control glow.
  nudgeLogin: () => void;
  // Changes on every nudge, so the header can restart its animation.
  loginNudge: number;
};

export const FeedbackContext = createContext<FeedbackContextValue | null>(null);

export function useFeedback(): FeedbackContextValue {
  const context = useContext(FeedbackContext);

  if (!context) {
    throw new Error("useFeedback must be used inside a FeedbackProvider");
  }

  return context;
}

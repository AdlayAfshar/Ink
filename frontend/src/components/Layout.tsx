import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router";

import { useAuth } from "../auth/useAuth";
import { useFeedback } from "../feedback/FeedbackContext";

const NUDGE_MS = 1800;

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" className="nav-icon">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4.2-4.2" />
    </svg>
  );
}

function BookIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" className="nav-icon">
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" />
      <path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" />
    </svg>
  );
}

export function Layout() {
  const { user, status } = useAuth();
  const { loginNudge } = useFeedback();
  const location = useLocation();
  const [glowing, setGlowing] = useState(false);
  const [lastNudge, setLastNudge] = useState(loginNudge);

  // Start the glow when a page asks for it, then let it fade out.
  if (loginNudge !== lastNudge) {
    setLastNudge(loginNudge);
    setGlowing(true);
  }

  useEffect(() => {
    if (!glowing) {
      return;
    }

    const timer = window.setTimeout(() => setGlowing(false), NUDGE_MS);
    return () => window.clearTimeout(timer);
  }, [glowing, lastNudge]);

  // Bring the user back to this exact page (and search) after logging in.
  const returnTo = { from: `${location.pathname}${location.search}` };
  const signedIn = status === "authenticated" && user;
  const initial = user?.email.charAt(0).toUpperCase() ?? "";

  return (
    <>
      <header className="app-header">
        <div className="app-header-inner">
          <Link to="/" className="brand" aria-label="Ink home">
            <span className="brand-mark" aria-hidden="true">
              ▲
            </span>
            Ink
          </Link>

          <div className="header-session">
            {signedIn ? (
              <Link to="/account" className="avatar-button" aria-label="Account" title={user.email}>
                <span className="avatar">{initial}</span>
              </Link>
            ) : status === "anonymous" ? (
              <div
                key={glowing ? `glow-${lastNudge}` : "idle"}
                className={`header-auth${glowing ? " nudge" : ""}`}
              >
                <Link to="/login" state={returnTo} className="header-auth-btn">
                  Log in
                </Link>
                <span className="header-auth-sep" aria-hidden="true" />
                <Link to="/register" state={returnTo} className="header-auth-btn">
                  Sign up
                </Link>
              </div>
            ) : null}
          </div>

          <nav className="main-nav" aria-label="Main navigation">
            {signedIn && (
              <NavLink to="/glossary">
                <BookIcon />
                Glossary
              </NavLink>
            )}
            <NavLink to="/" end>
              <SearchIcon />
              Search
            </NavLink>
          </nav>
        </div>
      </header>

      <main>
        <Outlet />
      </main>
    </>
  );
}

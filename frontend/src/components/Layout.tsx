import { NavLink, Outlet } from "react-router";

import { useAuth } from "../auth/useAuth";

export function Layout() {
  const { user, status, logout } = useAuth();

  return (
    <>
      <header className="site-header">
        <nav>
          <NavLink to="/" className="brand" end>
            Ink
          </NavLink>
          <NavLink to="/" end>
            Search
          </NavLink>
          <NavLink to="/glossary">Glossary</NavLink>
          <NavLink to="/review">Review</NavLink>
        </nav>

        <div className="session">
          {status === "authenticated" && user ? (
            <>
              <span className="muted">{user.email}</span>
              <button type="button" className="secondary" onClick={logout}>
                Log out
              </button>
            </>
          ) : status === "anonymous" ? (
            <>
              <NavLink to="/login">Log in</NavLink>
              <NavLink to="/register">Register</NavLink>
            </>
          ) : null}
        </div>
      </header>

      <main>
        <Outlet />
      </main>
    </>
  );
}

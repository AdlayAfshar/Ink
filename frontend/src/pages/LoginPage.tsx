import { Link, Navigate, useLocation, useNavigate } from "react-router";

import { useAuth } from "../auth/useAuth";
import { AuthForm } from "../components/AuthForm";

type LoginLocationState = {
  from?: string;
} | null;

const AUTH_PAGES = ["/login", "/register"];

export function LoginPage() {
  const { status, sessionExpired, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const state = location.state as LoginLocationState;
  const from = state?.from;
  const redirectTo =
    from && !AUTH_PAGES.includes(from) ? from : "/glossary";

  if (status === "authenticated") {
    return <Navigate to={redirectTo} replace />;
  }

  async function handleLogin(email: string, password: string) {
    await login(email, password);
    navigate(redirectTo, { replace: true });
  }

  return (
    <div className="auth-page">
      <h1>Log in</h1>

      {sessionExpired && (
        <p className="notice" role="status">
          Your session has expired. Please log in again.
        </p>
      )}

      <AuthForm
        submitLabel="Log in"
        pendingLabel="Logging in..."
        passwordAutoComplete="current-password"
        onSubmit={handleLogin}
      />

      <p className="muted">
        No account yet? <Link to="/register" state={location.state}>Sign up</Link>
      </p>
    </div>
  );
}

import { Link, Navigate, useLocation, useNavigate } from "react-router";

import { useAuth } from "../auth/useAuth";
import { AuthForm } from "../components/AuthForm";

export function RegisterPage() {
  const { status, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // Return to the page the user came from (for example the same search).
  const from = (location.state as { from?: string } | null)?.from;
  const redirectTo = from && !["/login", "/register"].includes(from) ? from : "/glossary";

  if (status === "authenticated") {
    return <Navigate to={redirectTo} replace />;
  }

  async function handleRegister(email: string, password: string) {
    // Registering also signs the user in, so they land straight in the app.
    await register(email, password);
    navigate(redirectTo, { replace: true });
  }

  return (
    <div className="auth-page">
      <h1>Create an account</h1>

      <AuthForm
        submitLabel="Register"
        pendingLabel="Creating account..."
        passwordAutoComplete="new-password"
        onSubmit={handleRegister}
      />

      <p className="muted">
        Already have an account? <Link to="/login" state={location.state}>Log in</Link>
      </p>
    </div>
  );
}

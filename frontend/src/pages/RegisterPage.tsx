import { Link, Navigate, useNavigate } from "react-router";

import { useAuth } from "../auth/useAuth";
import { AuthForm } from "../components/AuthForm";

export function RegisterPage() {
  const { status, register } = useAuth();
  const navigate = useNavigate();

  if (status === "authenticated") {
    return <Navigate to="/glossary" replace />;
  }

  async function handleRegister(email: string, password: string) {
    // Registering also signs the user in, so they land straight in the app.
    await register(email, password);
    navigate("/glossary", { replace: true });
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
        Already have an account? <Link to="/login">Log in</Link>
      </p>
    </div>
  );
}

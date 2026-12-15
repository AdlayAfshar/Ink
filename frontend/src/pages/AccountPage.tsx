import { useAuth } from "../auth/useAuth";

export function AccountPage() {
  const { user, logout } = useAuth();

  if (!user) {
    return null;
  }

  return (
    <section className="account-page">
      <h1>Account</h1>

      <div className="panel account-summary">
        <span className="avatar large">{user.email.charAt(0).toUpperCase()}</span>
        <div>
          <strong>{user.email.split("@")[0]}</strong>
          <p className="muted">{user.email}</p>
        </div>
        <button type="button" className="btn secondary" onClick={logout}>
          Log out
        </button>
      </div>
    </section>
  );
}

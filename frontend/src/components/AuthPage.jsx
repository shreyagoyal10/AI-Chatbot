import { useState } from "react";
import { loginUser } from "../api/client";

export default function AuthPage({ onAuthSuccess }) {
  const [userId, setUserId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const result = await loginUser({ userId, password });
      onAuthSuccess(result);
    } catch (err) {
      setError(err.message || "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <div className="brand-mark">AI</div>
          <div>
            <h1 className="auth-title">DocChat</h1>
            <p className="auth-subtitle">Sign in to chat with your PDFs</p>
          </div>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {error && <div className="alert-banner error">{error}</div>}

          <div className="field-group">
            <label htmlFor="auth-userid">User ID</label>
            <input
              id="auth-userid"
              type="text"
              placeholder="Enter your user ID"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              minLength={3}
              required
              autoComplete="username"
            />
          </div>

          <div className="field-group">
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              type="password"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
              autoComplete="current-password"
            />
          </div>

          <button type="submit" className="primary-btn" disabled={submitting}>
            {submitting ? "Signing in..." : "Sign In"}
          </button>

          <p className="auth-admin-note">
            Accounts are provisioned by the administrator.
          </p>
        </form>
      </div>
    </div>
  );
}

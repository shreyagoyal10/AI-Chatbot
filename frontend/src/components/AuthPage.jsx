import { useState } from "react";
import { loginUser, registerUser } from "../api/client";

export default function AuthPage({ onAuthSuccess }) {
  const [mode, setMode] = useState("login");
  const [userId, setUserId] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      const result =
        mode === "login"
          ? await loginUser({ userId, password })
          : await registerUser({ userId, name, password });

      onAuthSuccess(result);
    } catch (err) {
      setError(err.message || "Authentication failed");
    } finally {
      setSubmitting(false);
    }
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    setError("");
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

        <div className="auth-tabs" role="tablist">
          <button
            type="button"
            className={`auth-tab ${mode === "login" ? "active" : ""}`}
            onClick={() => switchMode("login")}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`auth-tab ${mode === "register" ? "active" : ""}`}
            onClick={() => switchMode("register")}
          >
            Sign Up
          </button>
        </div>

        <form className="auth-form" onSubmit={handleSubmit}>
          {error && <div className="alert-banner error">{error}</div>}

          <div className="field-group">
            <label htmlFor="auth-userid">User ID</label>
            <input
              id="auth-userid"
              type="text"
              placeholder="e.g. shreya123"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              minLength={3}
              required
              autoComplete="username"
            />
          </div>

          {mode === "register" && (
            <div className="field-group">
              <label htmlFor="auth-name">Full Name</label>
              <input
                id="auth-name"
                type="text"
                placeholder="e.g. Shreya Goyal"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
              />
            </div>
          )}

          <div className="field-group">
            <label htmlFor="auth-password">Password</label>
            <input
              id="auth-password"
              type="password"
              placeholder={mode === "register" ? "At least 6 characters" : "Enter password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
              autoComplete={mode === "login" ? "current-password" : "new-password"}
            />
          </div>

          <button type="submit" className="primary-btn" disabled={submitting}>
            {submitting
              ? mode === "login"
                ? "Signing in..."
                : "Creating account..."
              : mode === "login"
              ? "Sign In"
              : "Create Account"}
          </button>
        </form>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";

type Mode = "request" | "reset";

export function SaasPasswordResetForm({
  mode,
  token = "",
}: {
  mode: Mode;
  token?: string;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(
        mode === "request"
          ? "/api/saas/auth/password-reset/request"
          : "/api/saas/auth/password-reset/confirm",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(
            mode === "request"
              ? { email }
              : { token, password, passwordConfirmation }
          ),
        }
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Request failed.");
      if (mode === "reset") {
        setCompleted(true);
      } else {
        setMessage(result.message);
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div style={{ marginBottom: 22 }}>
          <Link className="saas-auth-brand" href="/">POS for Shops</Link>
          <h1 style={{ marginTop: 8 }}>
            {mode === "request" ? "Forgot your password?" : "Choose a new password"}
          </h1>
          <p className="muted">
            {mode === "request"
              ? "Enter the email address on your account and we will send a secure reset link if it exists."
              : "Your reset link is valid for one hour and can only be used once."}
          </p>
        </div>
        {error && <div className="notice error" role="alert">{error}</div>}
        {message && <div className="notice success" role="status">{message}</div>}
        {completed ? (
          <div className="notice success" role="status">
            Password updated successfully. <Link href="/login">Sign in</Link>
          </div>
        ) : mode === "reset" && !token ? (
          <div className="notice error" role="alert">
            This reset link is missing or invalid. <Link href="/forgot-password">Request another link</Link>
          </div>
        ) : (
          <form className="stack" onSubmit={(event) => void submit(event)}>
            {mode === "request" ? (
              <label>
                Email address
                <input
                  required
                  type="email"
                  maxLength={254}
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
            ) : (
              <>
                <label>
                  New password
                  <input
                    required
                    minLength={8}
                    maxLength={128}
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                  />
                </label>
                <label>
                  Confirm new password
                  <input
                    required
                    minLength={8}
                    maxLength={128}
                    type="password"
                    autoComplete="new-password"
                    value={passwordConfirmation}
                    onChange={(event) => setPasswordConfirmation(event.target.value)}
                  />
                </label>
              </>
            )}
            <button className="button primary full" disabled={busy}>
              {busy
                ? "Please wait..."
                : mode === "request"
                  ? "Send reset link"
                  : "Update password"}
            </button>
          </form>
        )}
        <div className="auth-links">
          <Link href="/login">Back to sign in</Link>
        </div>
      </section>
    </main>
  );
}

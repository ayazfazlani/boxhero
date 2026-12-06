"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function TeamPasswordResetForm({ token }: { token: string }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmation) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/saas/team-password-reset", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not update your password.");
      router.replace("/login?password=updated");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not update your password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page team-invite-page">
      <section className="auth-card">
        <span className="muted">ACCOUNT SECURITY</span>
        <h1>Set a new password</h1>
        {token ? (
          <>
            <p>Choose a password with at least 8 characters.</p>
            {error && <div className="notice error" role="alert">{error}</div>}
            <form className="saas-admin-form" onSubmit={(event) => void resetPassword(event)}>
              <label>
                New password
                <input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
              </label>
              <label>
                Confirm password
                <input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
              </label>
              <button className="button primary full" disabled={busy}>
                {busy ? "Updating password…" : "Update password"}
              </button>
            </form>
          </>
        ) : (
          <p>This password reset link is missing or invalid. Ask your team owner to send another.</p>
        )}
      </section>
    </main>
  );
}

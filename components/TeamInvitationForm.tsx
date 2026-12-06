"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export function TeamInvitationForm({ token }: { token: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function acceptInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/saas/team-invitations/accept", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token, name, password }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not accept this invitation.");
      router.replace("/login?invitation=accepted");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not accept this invitation.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page team-invite-page">
      <section className="auth-card">
        <span className="muted">TEAM INVITATION</span>
        <h1>Join the team</h1>
        {token ? (
          <>
            <p>Set your name and password to activate your team account.</p>
            {error && <div className="notice error" role="alert">{error}</div>}
            <form className="saas-admin-form" onSubmit={(event) => void acceptInvitation(event)}>
              <label>
                Your name
                <input required minLength={2} maxLength={120} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} />
              </label>
              <label>
                Password
                <input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
              </label>
              <button className="button primary full" disabled={busy}>
                {busy ? "Accepting invitation…" : "Accept invitation"}
              </button>
            </form>
          </>
        ) : (
          <p>This invitation link is missing or invalid. Ask your team owner to send another invitation.</p>
        )}
      </section>
    </main>
  );
}

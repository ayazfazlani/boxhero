"use client";

import Link from "next/link";
import { useState } from "react";

export function SaasVerifyForm({ token }: { token: string }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function verify() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/saas/auth/verify", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Verification failed.");
      setMessage(result.message);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Verification failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link className="saas-auth-brand" href="/">POS for Shops</Link>
        <h1 style={{ marginTop: 10 }}>Verify your email</h1>
        <p className="muted">Confirm this email to help with account recovery. Your free Starter plan is already active.</p>
        {error && <div className="notice error" role="alert">{error}</div>}
        {message && <div className="notice success" role="status">{message}</div>}
        {!message && (
          <button className="button primary full" disabled={busy || !token} onClick={() => void verify()}>
            {busy ? "Verifying…" : "Verify email address"}
          </button>
        )}
        {message && <div className="auth-links"><Link href="/login">Continue to sign in</Link></div>}
      </section>
    </main>
  );
}

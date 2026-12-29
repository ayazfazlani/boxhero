"use client";

import Link from "next/link";
import { useState } from "react";

export function SaasEmailChangeConfirmation({ token }: { token: string }) {
  const [message, setMessage] = useState("");
  const [warning, setWarning] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    setError("");
    setMessage("");
    setWarning("");
    try {
      const response = await fetch("/api/saas/auth/email-change/confirm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not confirm the email change.");
      setMessage(result.message || "Owner sign-in email updated and verified.");
      setWarning(result.warning || "");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not confirm the email change.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <Link className="saas-auth-brand" href="/">POS for Shops</Link>
        <h1 style={{ marginTop: 10 }}>Confirm owner email change</h1>
        <p className="muted">Confirm that you control the new email address. Your current sign-in email stays active until you confirm.</p>
        {error && <div className="notice error" role="alert">{error}</div>}
        {message && <div className="notice success" role="status">{message}</div>}
        {warning && <div className="notice error" role="status">{warning}</div>}
        {!message ? (
          <button className="button primary full" disabled={busy || !token} onClick={() => void confirm()}>
            {busy ? "Confirming…" : "Confirm email change"}
          </button>
        ) : (
          <div className="auth-links"><Link href="/login">Continue to sign in</Link></div>
        )}
      </section>
    </main>
  );
}

"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

type Mode = "login" | "register" | "forgot" | "reset";

export function AuthForm({ mode, token = "", initialEmail = "" }: { mode: Mode; token?: string; initialEmail?: string }) {
  const router = useRouter();
  const [values, setValues] = useState({ name: "", email: initialEmail, password: "", password_confirmation: "" });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const title = { login: "Welcome back", register: "Accept your invitation", forgot: "Reset your password", reset: "Choose a new password" }[mode];
  const endpoint = { login: "/api/auth/login", register: "/api/auth/register", forgot: "/api/auth/forgot-password", reset: "/api/auth/reset-password" }[mode];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...values, token }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Request failed.");
      if (mode === "login" || mode === "register") {
        router.replace("/dashboard");
        router.refresh();
      } else {
        setMessage(data.message);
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
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", marginBottom: 20, gap: 8 }}>
          <img
            src="/icons/android/android-launchericon-192-192.png"
            alt="Jami Trading Logo"
            width={44}
            height={44}
            style={{ borderRadius: 4, boxShadow: "0 2px 8px rgba(0, 0, 0, 0.06)", objectFit: "contain" }}
          />
          <div style={{ textAlign: "center" }}>
            <span style={{ display: "block", fontSize: 13, fontWeight: 800, letterSpacing: "1.4px", color: "var(--ink)" }}>JAMI TRADING</span>
            <span style={{ fontSize: 10, color: "var(--muted)", fontWeight: 700, letterSpacing: "1.8px" }}>INVENTORY</span>
          </div>
        </div>
        {mode === "login" ? <h1 style={{ textAlign: "center" }}>Sign In</h1> : <h1 style={{ textAlign: "center" }}>{title}</h1>}
        {mode === "register" && <p className="muted">Create your account using the email address that received your invitation.</p>}
        {error && <div className="notice error" role="alert">{error}</div>}
        {message && <div className="notice success" role="status">{message}</div>}
        <form className="stack" onSubmit={submit}>
          {mode === "register" && <label>Full name<input required maxLength={255} autoComplete="name" value={values.name} onChange={(e) => setValues({ ...values, name: e.target.value })} /></label>}
          {(mode !== "reset" || initialEmail) && (
            <label>{mode === "login" ? "" : "Email address"}<input required type="email" placeholder={mode === "login" ? "Email" : undefined} autoComplete="email" value={values.email} readOnly={mode === "register" || (mode === "reset" && !!initialEmail)} onChange={(e) => setValues({ ...values, email: e.target.value })} /></label>
          )}
          {(mode === "login" || mode === "register" || mode === "reset") && (
            <>
              <label>{mode === "login" ? "" : "Password"}<input required minLength={8} type="password" placeholder={mode === "login" ? "Password" : undefined} autoComplete={mode === "login" ? "current-password" : "new-password"} value={values.password} onChange={(e) => setValues({ ...values, password: e.target.value })} /></label>
              {mode !== "login" && <label>Confirm password<input required minLength={8} type="password" autoComplete="new-password" value={values.password_confirmation} onChange={(e) => setValues({ ...values, password_confirmation: e.target.value })} /></label>}
            </>
          )}
          <button className="button primary full" disabled={busy}>{busy ? "Please wait…" : mode === "login" ? "Login" : mode === "register" ? "Create account" : mode === "forgot" ? "Send reset link" : "Save password"}</button>
        </form>
        <div className="auth-links" suppressHydrationWarning>
          {mode === "login" && <Link href="/forgot-password">Forgot your password?</Link>}
          {mode === "login" && <Link href="/saas/login">Sign in to business account (SaaS)</Link>}
          {mode === "login" && <Link href="/saas/register">Create a business account</Link>}
          {(mode === "forgot" || mode === "reset") && <Link href="/login">Back to sign in</Link>}
          {mode === "register" && <Link href="/login">Already have an account? Sign in</Link>}
        </div>
        <p className="auth-powered-by">
          Powered by <a href="https://masofts.com" target="_blank" rel="noopener noreferrer">masofts.com</a>
        </p>
      </section>
    </main>
  );
}

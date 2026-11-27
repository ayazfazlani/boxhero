"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { businessCategories } from "@/lib/saas-categories";

type Mode = "register" | "login";

const categoryLabels: Record<string, string> = {
  general_retail: "General retail",
  clothing: "Clothing & fashion",
  electronics: "Electronics",
  mobile: "Mobile shop & services",
  pharmacy: "Pharmacy",
  hotel: "Hotel & hospitality",
  other: "Other business",
};

const registrationFields = {
  ownerName: "",
  email: "",
  password: "",
  passwordConfirmation: "",
  tenantSubdomain: "",
  category: "general_retail",
};

export function SaasAuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [values, setValues] = useState(registrationFields);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [showResend, setShowResend] = useState(false);
  const [busy, setBusy] = useState(false);
  const [accountCreated, setAccountCreated] = useState(false);
  const [verificationEmailSent, setVerificationEmailSent] = useState(false);
  const [verificationRequired, setVerificationRequired] = useState(true);
  const [creationAttempted, setCreationAttempted] = useState(false);
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "register") setCreationAttempted(true);
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(
        mode === "register"
          ? "/api/saas/auth/register"
          : "/api/saas/auth/login",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(mode === "register"
            ? values
            : { email: values.email, password: values.password }),
        }
      );
      const result = await response.json();
      if (!response.ok) {
        if (mode === "register" && result.accountCreated === true) {
          setAccountCreated(true);
          setShowResend(true);
          setVerificationEmailSent(result.verificationEmailSent === true);
          if (typeof result.tenantSubdomain === "string") {
            setValues((current) => ({ ...current, tenantSubdomain: result.tenantSubdomain }));
          }
          setMessage(result.message || "Your account has been created.");
          return;
        }
        throw new Error(result.error || "Request failed.");
      }
      if (mode === "register") {
        setAccountCreated(true);
        setVerificationEmailSent(result.verificationEmailSent === true);
        setVerificationRequired(result.verificationRequired !== false);
        setIsPlatformAdmin(result.isPlatformAdmin === true);
        if (typeof result.tenantSubdomain === "string") {
          setValues((current) => ({ ...current, tenantSubdomain: result.tenantSubdomain }));
        }
        setMessage(result.message);
        if (result.verificationRequired === false) {
          setShowResend(false);
          router.replace(result.isPlatformAdmin ? "/platform-admin" : "/saas");
          router.refresh();
        } else {
          setShowResend(true);
        }
        return;
      }
      router.replace(result.isPlatformAdmin ? "/platform-admin" : "/saas");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }

  async function resendVerification() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/saas/auth/verification/resend", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: values.email }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Request failed.");
      setMessage(result.message);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }

  function update(field: keyof typeof values, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  return (
    <main className="auth-page">
      <section className="auth-card" style={{ maxWidth: mode === "register" ? 600 : 440 }}>
        <div style={{ marginBottom: 22 }}>
          <span className="muted">SHUMBURO COMMERCE</span>
          <h1 style={{ marginTop: 8 }}>
            {mode === "register" ? "Set up your business" : "Welcome back"}
          </h1>
          <p className="muted">
            {mode === "register"
              ? "Create your account with your name, email, password, and a tenant subdomain."
              : "Sign in to your stores, team, and business workspace."}
          </p>
        </div>
        {error && (
          <div className="notice error" role="alert">
            {mode === "register" && creationAttempted && <strong>Account not created. </strong>}
            {error}
          </div>
        )}
        {message && <div className="notice success" role="status">{message}</div>}
        {accountCreated && (
          <div className="saas-account-created" role="status">
            <strong>Account created</strong>
            <span>Tenant subdomain: <b>{values.tenantSubdomain}</b></span>
            <span>Account email: <b>{values.email}</b></span>
            <span>{!verificationRequired
              ? "Email verification is skipped in development. Your account is active and you are signed in."
              : verificationEmailSent
              ? "Verify your email before signing in. Check your inbox and spam folder."
              : "The account is saved, but we could not send the verification email. Use the resend button after email delivery is configured."}</span>
          </div>
        )}
        {accountCreated && !verificationRequired && (
          <div className="stack">
            <Link
              className="button primary full"
              href={isPlatformAdmin ? "/platform-admin" : "/saas"}
            >
              {isPlatformAdmin ? "Open super admin dashboard" : "Open business workspace"}
            </Link>
          </div>
        )}
        {showResend && mode === "register" && (
          <div className="stack">
            <button className="button full" type="button" disabled={busy || !values.email} onClick={() => void resendVerification()}>
              {busy ? "Please wait…" : "Resend verification email"}
            </button>
            <Link className="button primary full" href="/saas/login">Continue to sign in</Link>
          </div>
        )}
        {!accountCreated && <form className="stack" onSubmit={submit}>
          {mode === "register" && (
            <>
              <label>
                Name
                <input required maxLength={160} autoComplete="name" value={values.ownerName} onChange={(event) => update("ownerName", event.target.value)} />
              </label>
              <label>
                Business type <span className="muted">(you can change this later)</span>
                <select value={values.category} onChange={(event) => update("category", event.target.value)}>
                  {businessCategories.map((category) => <option key={category} value={category}>{categoryLabels[category]}</option>)}
                </select>
              </label>
              <label>
                Tenant subdomain
                <input required minLength={3} maxLength={32} pattern="[a-z0-9]+(-[a-z0-9]+)*" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="my-store" value={values.tenantSubdomain} onChange={(event) => update("tenantSubdomain", event.target.value.toLowerCase())} />
                <small className="muted">Use 3–32 lowercase letters, numbers, or single hyphens. You’ll use this to identify your business.</small>
              </label>
            </>
          )}
          <label>
            Email address
            <input required type="email" maxLength={254} autoComplete="email" value={values.email} onChange={(event) => update("email", event.target.value)} />
          </label>
          <label>
            Password
            <input required minLength={mode === "register" ? 8 : 1} maxLength={128} type="password" autoComplete={mode === "register" ? "new-password" : "current-password"} value={values.password} onChange={(event) => update("password", event.target.value)} />
          </label>
          {mode === "register" && (
            <label>
              Confirm password
              <input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={values.passwordConfirmation} onChange={(event) => update("passwordConfirmation", event.target.value)} />
            </label>
          )}
          <button className="button primary full" disabled={busy}>
            {busy ? "Please wait…" : mode === "register" ? "Create business account" : "Sign in"}
          </button>
        </form>}
        {!accountCreated && <div className="auth-links">
          {mode === "register" ? (
            <Link href="/saas/login">Already have an account? Sign in</Link>
          ) : (
            <Link href="/saas/register">Create a business account</Link>
          )}
          <Link href="/login">Inventory app sign in</Link>
        </div>}
      </section>
    </main>
  );
}

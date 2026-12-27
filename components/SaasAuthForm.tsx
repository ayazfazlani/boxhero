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
  tenantSubdomain: "",
  category: "general_retail",
  whatsappCountryCode: "",
  whatsappNumber: "",
};

const whatsappCountryCodes = [
  ["US / Canada", "+1"],
  ["United Kingdom", "+44"],
  ["Pakistan", "+92"],
  ["India", "+91"],
  ["United Arab Emirates", "+971"],
  ["Saudi Arabia", "+966"],
  ["Qatar", "+974"],
  ["Kuwait", "+965"],
  ["Bahrain", "+973"],
  ["Oman", "+968"],
  ["Bangladesh", "+880"],
  ["Sri Lanka", "+94"],
  ["Australia", "+61"],
  ["New Zealand", "+64"],
  ["Singapore", "+65"],
  ["Malaysia", "+60"],
  ["Indonesia", "+62"],
  ["Philippines", "+63"],
  ["Thailand", "+66"],
  ["Japan", "+81"],
  ["South Korea", "+82"],
  ["China", "+86"],
  ["Germany", "+49"],
  ["France", "+33"],
  ["Italy", "+39"],
  ["Spain", "+34"],
  ["Netherlands", "+31"],
  ["Switzerland", "+41"],
  ["Sweden", "+46"],
  ["Turkey", "+90"],
  ["Egypt", "+20"],
  ["South Africa", "+27"],
  ["Nigeria", "+234"],
  ["Kenya", "+254"],
  ["Brazil", "+55"],
  ["Mexico", "+52"],
] as const;

export function SaasAuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [values, setValues] = useState(registrationFields);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [creationAttempted, setCreationAttempted] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode === "register") setCreationAttempted(true);
    setBusy(true);
    setError("");
    try {
      const response = await fetch(
        mode === "register"
          ? "/api/saas/auth/register"
          : "/api/saas/auth/login",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(mode === "register"
            ? { ...values, passwordConfirmation: values.password }
            : { email: values.email, password: values.password }),
        }
      );
      const result = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Request failed.");
      }
      if (mode === "register") {
        router.replace(result.isPlatformAdmin ? "/platform-admin" : "/app");
        router.refresh();
        return;
      }
      router.replace(result.isPlatformAdmin ? "/platform-admin" : "/app");
      router.refresh();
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
    <main className={`auth-page ${mode === "register" ? "saas-register-page" : "saas-login-page"}`}>
      {mode === "register" ? (
        <div className="saas-auth-layout">
          <aside className="saas-register-intro">
            <Link className="saas-auth-brand" href="/">POS for Shops</Link>
            <p className="saas-register-eyebrow">MADE FOR INDEPENDENT SHOPS</p>
            <h2>Know your stock. Keep your shop moving.</h2>
            <p className="saas-register-description">
              Bring sales and inventory together in one workspace, ready to use as soon as you sign up.
            </p>
            <ul className="saas-register-benefits">
              <li>Point of sale and inventory in one place</li>
              <li>Free Starter plan with no trial period</li>
              <li>No credit card required</li>
            </ul>
            <Link className="saas-register-support" href="/support">Questions? Visit support</Link>
          </aside>
          <section className="auth-card saas-register-card">
            <div className="saas-auth-heading">
              <span className="saas-register-plan">FREE STARTER PLAN</span>
              <h1>Create your business account</h1>
              <p className="saas-auth-copy">
                Get started in a few steps—no credit card required. You can verify your email later for account recovery.
              </p>
            </div>
            {error && (
              <div className="notice error" role="alert">
                {creationAttempted && <strong>Account not created. </strong>}
                {error}
              </div>
            )}
            <form className="stack saas-auth-form" onSubmit={submit}>
              <label>
                Your name
                <input required maxLength={160} autoComplete="name" value={values.ownerName} onChange={(event) => update("ownerName", event.target.value)} />
              </label>
              <label>
                Business type <span className="muted">(optional)</span>
                <select value={values.category} onChange={(event) => update("category", event.target.value)}>
                  {businessCategories.map((category) => <option key={category} value={category}>{categoryLabels[category]}</option>)}
                </select>
              </label>
              <label className="saas-auth-field-wide">
                Business workspace name
                <input required minLength={3} maxLength={32} pattern="[a-z0-9]+(-[a-z0-9]+)*" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="my-store" value={values.tenantSubdomain} onChange={(event) => update("tenantSubdomain", event.target.value.toLowerCase())} />
                <small className="saas-field-hint">Use 3–32 lowercase letters, numbers, or single hyphens. You can use your shop name.</small>
              </label>
              <label>
                Work email
                <input required type="email" maxLength={254} autoComplete="email" value={values.email} onChange={(event) => update("email", event.target.value)} />
              </label>
              <label>
                Create a password
                <input required minLength={8} maxLength={128} type="password" autoComplete="new-password" value={values.password} onChange={(event) => update("password", event.target.value)} />
                <small className="saas-field-hint">At least 8 characters.</small>
              </label>
              <details className="saas-register-optional saas-auth-field-wide">
                <summary>Add a WhatsApp number <span>(optional)</span></summary>
                <div className="saas-phone-input-row">
                  <label>
                    Country code
                    <select
                      value={values.whatsappCountryCode}
                      onChange={(event) => update("whatsappCountryCode", event.target.value)}
                    >
                      <option value="">Select country code</option>
                      {whatsappCountryCodes.map(([country, code]) => (
                        <option key={`${country}-${code}`} value={code}>{country} ({code})</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    WhatsApp number
                    <input
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      maxLength={24}
                      value={values.whatsappNumber}
                      onChange={(event) => update("whatsappNumber", event.target.value)}
                      placeholder="300 1234567"
                    />
                  </label>
                </div>
              </details>
              <button className="button primary full saas-auth-submit" disabled={busy}>
                {busy ? "Creating your workspace…" : "Create free account"}
              </button>
            </form>
            <div className="auth-links">
              <Link href="/login">Already have an account? Sign in</Link>
            </div>
            <p className="saas-register-reassurance">Free to start · No credit card · No trial expiration</p>
          </section>
        </div>
      ) : (
        <div className="saas-auth-layout">
          <aside className="saas-register-intro">
            <Link className="saas-auth-brand" href="/">POS for Shops</Link>
            <p className="saas-register-eyebrow">YOUR SHOP, ALL IN ONE PLACE</p>
            <h2>Welcome back. Let’s keep things moving.</h2>
            <p className="saas-register-description">
              Sign in to get back to your sales, stock, team, and business workspace.
            </p>
            <ul className="saas-register-benefits">
              <li>Point of sale and inventory in one place</li>
              <li>Your business workspace, ready when you are</li>
              <li>Need a hand? Support is here to help</li>
            </ul>
            <Link className="saas-register-support" href="/support">Visit support</Link>
          </aside>
          <section className="auth-card saas-login-card">
            <div className="saas-auth-heading">
              <span className="saas-register-plan">SECURE SIGN IN</span>
              <h1>Sign in to your account</h1>
              <p className="saas-auth-copy">Use your business email and password to continue.</p>
            </div>
            {error && <div className="notice error" role="alert">{error}</div>}
            <form className="stack saas-auth-form saas-login-form" onSubmit={submit}>
              <label>
                Email address
                <input required type="email" maxLength={254} autoComplete="email" value={values.email} onChange={(event) => update("email", event.target.value)} />
              </label>
              <label>
                Password
                <input required type="password" autoComplete="current-password" value={values.password} onChange={(event) => update("password", event.target.value)} />
              </label>
              <button className="button primary full saas-auth-submit" disabled={busy}>
                {busy ? "Signing you in…" : "Sign in"}
              </button>
            </form>
            <div className="auth-links">
              <Link href="/forgot-password">Forgot your password?</Link>
              <Link href="/register">Create a business account</Link>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}

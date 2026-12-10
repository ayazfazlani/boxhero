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
            ? values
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
    <main className="auth-page">
      <section className="auth-card" style={{ maxWidth: mode === "register" ? 600 : 440 }}>
        <div style={{ marginBottom: 22 }}>
          <Link className="saas-auth-brand" href="/">POS for Shops</Link>
          <h1 style={{ marginTop: 8 }}>
            {mode === "register" ? "Set up your business" : "Welcome back"}
          </h1>
          <p className="muted">
            {mode === "register"
              ? "Create your account and start setting up your business. Email verification can be completed later."
              : "Sign in to your stores, team, and business workspace."}
          </p>
        </div>
        {error && (
          <div className="notice error" role="alert">
            {mode === "register" && creationAttempted && <strong>Account not created. </strong>}
            {error}
          </div>
        )}
        <form className="stack" onSubmit={submit}>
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
              <div className="saas-phone-input-row">
                <label>
                  WhatsApp country code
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
                  WhatsApp number <span className="muted">(optional)</span>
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
              <small className="muted">Add a WhatsApp number if you’d like us to contact you for support.</small>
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
        </form>
        <div className="auth-links">
          {mode === "register" ? (
            <Link href="/login">Already have an account? Sign in</Link>
          ) : (
            <>
              <Link href="/forgot-password">Forgot your password?</Link>
              <Link href="/register">Create a business account</Link>
            </>
          )}
        </div>
      </section>
    </main>
  );
}

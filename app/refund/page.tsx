import type { Metadata } from "next";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";
import { getSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Refund Policy | POS for Shops",
  description: "Refund and subscription cancellation information for POS for Shops.",
  alternates: { canonical: `${getSiteUrl()}/refund` },
  openGraph: {
    title: "Refund Policy | POS for Shops",
    description: "Refund and subscription cancellation information for POS for Shops.",
    url: `${getSiteUrl()}/refund`,
    type: "website",
  },
};

export default function RefundPage() {
  return (
    <div className="public-root-wrapper">
      <PublicNavbar />

      <main className="public-section">
        <div className="public-container max-w-3xl public-legal-content">
          <h1>Refund Policy</h1>
          <p className="muted">Effective date: November 2026</p>

          <h2>1. Paid plans</h2>
          <p>
            Paid plan checkout and payment processing are not currently enabled in this application. No payment or refund is processed here.
          </p>

          <h2>2. How to Request a Refund</h2>
          <p>
            If you have a billing question, contact the account administrator who manages your POS for Shops account.
          </p>

          <h2>3. Free Plan</h2>
          <p>
            The Starter plan does not require a payment method in this application.
          </p>
        </div>
      </main>

      <PublicFooter currentLocale="en" />
    </div>
  );
}

import type { Metadata } from "next";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";

export const metadata: Metadata = {
  title: "Refund Policy | Stockify",
  description: "Stockify refund and subscription cancellation guidelines.",
};

export default function RefundPage() {
  return (
    <div className="public-root-wrapper">
      <PublicNavbar />

      <main className="public-section">
        <div className="public-container max-w-3xl public-legal-content">
          <h1>Refund Policy</h1>
          <p className="muted">Effective date: November 2026</p>

          <h2>1. 14-Day Money-Back Guarantee</h2>
          <p>
            We want you to be completely satisfied with Stockify. If you upgrade to our paid Growth or Business plans and find that the platform does not meet your store&apos;s requirements, you may request a 100% refund within 14 days of your initial payment.
          </p>

          <h2>2. How to Request a Refund</h2>
          <p>
            To initiate a refund, email billing@stockify.jamitrading.com with your store account name and registered email address. Refunds are processed back to the original payment method within 5-7 business days.
          </p>

          <h2>3. Free Plan</h2>
          <p>
            Our Starter plan is completely free forever and does not require a payment method, so no charges ever apply.
          </p>
        </div>
      </main>

      <PublicFooter currentLocale="en" />
    </div>
  );
}

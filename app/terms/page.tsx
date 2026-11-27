import type { Metadata } from "next";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";

export const metadata: Metadata = {
  title: "Terms of Service | Stockify",
  description: "Stockify terms of service, acceptable use policies, and subscription conditions.",
};

export default function TermsPage() {
  return (
    <div className="public-root-wrapper">
      <PublicNavbar />

      <main className="public-section">
        <div className="public-container max-w-3xl public-legal-content">
          <h1>Terms of Service</h1>
          <p className="muted">Effective date: November 2026</p>

          <h2>1. Agreement to Terms</h2>
          <p>
            By accessing or using Stockify (&quot;the Service&quot;), you agree to be bound by these terms. If you are registering an account on behalf of a company, retail store, or legal entity, you represent that you have the authority to bind that entity.
          </p>

          <h2>2. Permitted Use</h2>
          <p>
            Stockify is provided for lawful retail, inventory management, point of sale, and e-commerce purposes. You agree not to upload fraudulent products, reverse engineer the platform, or misuse staff access permissions.
          </p>

          <h2>3. Subscriptions & Billing</h2>
          <p>
            Our Starter plan is free forever. Paid tiers (Growth and Business) are billed on a recurring monthly or annual basis. You may cancel your subscription at any time through your business settings dashboard.
          </p>

          <h2>4. Service Availability & SLA</h2>
          <p>
            We strive to maintain 99.9% uptime. Stockify incorporates offline caching capabilities via Progressive Web App technology so that cashier registers can continue processing sales during brief internet dropouts.
          </p>

          <h2>5. Limitation of Liability</h2>
          <p>
            Stockify will not be liable for indirect, incidental, or consequential damages resulting from store operation discrepancies, stock count errors, or connectivity interruptions.
          </p>
        </div>
      </main>

      <PublicFooter currentLocale="en" />
    </div>
  );
}

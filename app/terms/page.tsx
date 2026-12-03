import type { Metadata } from "next";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";
import { getSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Terms of Service | POS for Shops",
  description: "Terms for using POS for Shops retail point-of-sale and inventory software.",
  alternates: { canonical: `${getSiteUrl()}/terms` },
  openGraph: {
    title: "Terms of Service | POS for Shops",
    description: "Terms for using POS for Shops point-of-sale and inventory software.",
    url: `${getSiteUrl()}/terms`,
    type: "website",
  },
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
            By accessing or using POS for Shops (&quot;the Service&quot;), you agree to these terms. If you register on behalf of a company, retail store, or legal entity, you represent that you have the authority to bind that entity.
          </p>

          <h2>2. Permitted Use</h2>
          <p>
            The Service is provided for lawful retail, inventory management, point-of-sale, and e-commerce purposes. You agree not to upload fraudulent products, reverse engineer the platform, or misuse staff access permissions.
          </p>

          <h2>3. Subscriptions & Billing</h2>
          <p>
            The Starter plan is free. Paid plan availability and billing terms will be shown when payment processing is enabled for your account. Plan changes are not currently processed through this application.
          </p>

          <h2>4. Service Availability</h2>
          <p>
            Service availability may be affected by maintenance, connectivity, or events outside our control. Some pages and app assets may be available offline after they have been cached by your browser.
          </p>

          <h2>5. Limitation of Liability</h2>
          <p>
            POS for Shops will not be liable for indirect, incidental, or consequential damages resulting from store operation discrepancies, stock count errors, or connectivity interruptions.
          </p>
        </div>
      </main>

      <PublicFooter currentLocale="en" />
    </div>
  );
}

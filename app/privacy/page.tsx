import type { Metadata } from "next";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";
import { getSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Privacy Policy | POS for Shops",
  description: "Learn how POS for Shops handles account, business, inventory, and customer order information.",
  alternates: { canonical: `${getSiteUrl()}/privacy` },
  openGraph: {
    title: "Privacy Policy | POS for Shops",
    description: "How POS for Shops handles account and business information.",
    url: `${getSiteUrl()}/privacy`,
    type: "website",
  },
};

export default function PrivacyPage() {
  return (
    <div className="public-root-wrapper">
      <PublicNavbar />

      <main className="public-section">
        <div className="public-container max-w-3xl public-legal-content">
          <h1>Privacy Policy</h1>
          <p className="muted">Last updated: November 2026</p>

          <h2>1. Introduction</h2>
          <p>
            POS for Shops collects information needed to provide its point-of-sale and inventory services. This policy explains what information we collect when you use the platform and how it is used.
          </p>

          <h2>2. Information We Collect</h2>
          <p>
            We collect information you provide directly to us: your business name, contact details, email address, store locations, and catalog inventory data. We do not sell your customer or transaction data to any third parties.
          </p>

          <h2>3. Multi-Tenant Data Isolation</h2>
          <p>
            Business account data is scoped to the business account using the platform&apos;s tenant-aware data access controls.
          </p>

          <h2>4. Customer Orders & WhatsApp Data</h2>
          <p>
            When customers place orders through your public storefront, their contact name, delivery address, and phone number are securely provided solely for the purpose of fulfilling that order.
          </p>

          <h2>5. Contact Us</h2>
          <p>
            For privacy questions or data requests, use the contact details provided by your POS for Shops account administrator.
          </p>
        </div>
      </main>

      <PublicFooter currentLocale="en" />
    </div>
  );
}

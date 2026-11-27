import type { Metadata } from "next";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";

export const metadata: Metadata = {
  title: "Privacy Policy | Stockify",
  description: "Stockify privacy policy and data protection commitments for store owners and customers.",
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
            At Stockify, we take your privacy and the confidentiality of your retail business seriously. This policy explains what information we collect when you use our Point of Sale (POS) and inventory platform, and how we protect it.
          </p>

          <h2>2. Information We Collect</h2>
          <p>
            We collect information you provide directly to us: your business name, contact details, email address, store locations, and catalog inventory data. We do not sell your customer or transaction data to any third parties.
          </p>

          <h2>3. Multi-Tenant Data Isolation</h2>
          <p>
            Every tenant on Stockify operates within an isolated database scope enforced by Postgres Row-Level Security (RLS) and cryptographic tenant context bindings. Your store inventory, sales, and employee accounts are never visible to other businesses.
          </p>

          <h2>4. Customer Orders & WhatsApp Data</h2>
          <p>
            When customers place orders through your public storefront, their contact name, delivery address, and phone number are securely provided solely for the purpose of fulfilling that order.
          </p>

          <h2>5. Contact Us</h2>
          <p>
            If you have questions about our data handling practices or wish to request data export, please contact support@stockify.jamitrading.com.
          </p>
        </div>
      </main>

      <PublicFooter currentLocale="en" />
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { IconWhatsApp } from "@/components/icons/PublicIcons";
import { PublicFooter } from "@/components/PublicFooter";
import { PublicNavbar } from "@/components/PublicNavbar";
import { supportWhatsAppDisplayPhone, supportWhatsAppUrl } from "@/lib/support-contact";
import { getSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Support | POS for Shops",
  description: "Get help with your POS for Shops account, setup, billing, inventory, or storefront.",
  alternates: { canonical: `${getSiteUrl()}/support` },
  openGraph: {
    title: "Support | POS for Shops",
    description: "Get help with your POS for Shops account, setup, billing, inventory, or storefront.",
    url: `${getSiteUrl()}/support`,
    type: "website",
  },
};

const supportTopics = [
  {
    number: "01",
    title: "Account and access",
    description: "Sign-in trouble, account setup, team invitations, and permissions.",
  },
  {
    number: "02",
    title: "Products and inventory",
    description: "Catalog setup, stock counts, locations, barcodes, and imports.",
  },
  {
    number: "03",
    title: "Plans and billing",
    description: "Plan questions, subscription settings, invoices, and payment issues.",
  },
  {
    number: "04",
    title: "Online storefront",
    description: "Store visibility, product listings, customer enquiries, and WhatsApp orders.",
  },
];

export default function SupportPage() {
  return (
    <div className="public-root-wrapper">
      <PublicNavbar />
      <main className="support-page">
        <section className="support-hero">
          <div className="public-container support-hero-inner">
            <p className="support-eyebrow">POS FOR SHOPS SUPPORT</p>
            <h1>How can we help your shop?</h1>
            <p className="support-hero-copy">
              Tell us what you’re trying to do and where you got stuck. Our support team is
              available on WhatsApp to help with the POS for Shops platform.
            </p>
            <a
              className="support-primary-action"
              href={supportWhatsAppUrl("Hello POS for Shops support, I need help with: ")}
              target="_blank"
              rel="noopener noreferrer"
            >
              <IconWhatsApp size={20} aria-hidden="true" />
              Chat with support
            </a>
            <p className="support-phone">
              WhatsApp: <span>{supportWhatsAppDisplayPhone}</span>
            </p>
          </div>
        </section>

        <section className="public-container support-content" aria-labelledby="support-topics-title">
          <div className="support-section-heading">
            <p className="support-eyebrow">GET THE RIGHT HELP</p>
            <h2 id="support-topics-title">What can we help you with?</h2>
            <p>Start a WhatsApp chat and mention the area that best describes your question.</p>
          </div>
          <div className="support-topic-grid">
            {supportTopics.map((topic) => (
              <article className="support-topic-card" key={topic.number}>
                <span className="support-topic-number">{topic.number}</span>
                <h3>{topic.title}</h3>
                <p>{topic.description}</p>
              </article>
            ))}
          </div>

          <aside className="support-message-card">
            <div>
              <h2>Help us resolve it faster</h2>
              <p>Include these details in your message when they apply:</p>
              <ul>
                <li>Your business name and the email used for your account</li>
                <li>The page or feature you were using and what you expected</li>
                <li>The exact error text and steps to reproduce the issue</li>
              </ul>
              <p className="support-security-note">
                Never send your password, one-time code, or full payment-card details.
              </p>
            </div>
            <div className="support-message-links">
              <Link href="/login">Sign in to your account</Link>
              <Link href="/pricing">View plans and pricing</Link>
              <Link href="/refund">Read the refund policy</Link>
            </div>
          </aside>
        </section>
      </main>
      <PublicFooter currentLocale="en" />
    </div>
  );
}

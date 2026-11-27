import type { Metadata } from "next";
import Link from "next/link";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";
import { IconCheck } from "@/components/icons/PublicIcons";

export const metadata: Metadata = {
  title: "Pricing Plans — Simple & Transparent | POS for Shops",
  description: "Start free forever with POS for Shops. Cloud POS, inventory, barcode scanning, and multi-store management.",
};

export default function PricingPage() {
  return (
    <div className="public-root-wrapper">
      <PublicNavbar />

      <main className="public-section">
        <div className="public-container">
          <div className="public-section-head">
            <span className="public-section-badge">Pricing & Plans</span>
            <h1>Simple, Transparent Pricing For Any Size Business</h1>
            <p>Start 100% free with no expiration. Upgrade when you need more branches and advanced permissions.</p>
          </div>

          <div className="public-pricing-grid">
            <div className="public-pricing-card">
              <div className="pricing-card-head">
                <h3>Starter Plan</h3>
                <p>Perfect for single-store retailers and independent shopkeepers.</p>
                <div className="pricing-price">
                  <strong>$0</strong>
                  <span>/month</span>
                </div>
              </div>
              <ul className="pricing-features">
                <li><IconCheck size={16} /> 1 Store with POS register</li>
                <li><IconCheck size={16} /> 1 Inventory location</li>
                <li><IconCheck size={16} /> Up to 1,000 products & variants</li>
                <li><IconCheck size={16} /> Unlimited billing & receipts</li>
                <li><IconCheck size={16} /> Public online storefront with WhatsApp orders</li>
                <li><IconCheck size={16} /> Basic sales reports</li>
              </ul>
              <Link href="/saas/register" className="public-btn-secondary full-width">
                Get Started Free
              </Link>
            </div>

            <div className="public-pricing-card popular">
              <div className="popular-badge">Recommended for Multi-Store</div>
              <div className="pricing-card-head">
                <h3>Growth Plan</h3>
                <p>Designed for multi-location stores and busy retail boutiques.</p>
                <div className="pricing-price">
                  <strong>$19</strong>
                  <span>/month</span>
                </div>
              </div>
              <ul className="pricing-features">
                <li><IconCheck size={16} /> Up to 5 Stores</li>
                <li><IconCheck size={16} /> 5 Inventory locations & warehouses</li>
                <li><IconCheck size={16} /> Up to 15,000 products</li>
                <li><IconCheck size={16} /> Inter-branch stock transfers</li>
                <li><IconCheck size={16} /> Barcode scanner & label printing</li>
                <li><IconCheck size={16} /> Cashier permissions & staff role control</li>
                <li><IconCheck size={16} /> Gross profit margins & audit logs</li>
                <li><IconCheck size={16} /> Priority support</li>
              </ul>
              <Link href="/saas/register" className="public-btn-primary full-width">
                Start Growth Plan
              </Link>
            </div>

            <div className="public-pricing-card">
              <div className="pricing-card-head">
                <h3>Business Plan</h3>
                <p>Full suite for retail chains, supermarkets, and wholesale distributors.</p>
                <div className="pricing-price">
                  <strong>$49</strong>
                  <span>/month</span>
                </div>
              </div>
              <ul className="pricing-features">
                <li><IconCheck size={16} /> Unlimited Stores & branches</li>
                <li><IconCheck size={16} /> Unlimited Inventory locations</li>
                <li><IconCheck size={16} /> Unlimited Products & variants</li>
                <li><IconCheck size={16} /> Custom domain support</li>
                <li><IconCheck size={16} /> Advanced audit trails & fraud detection</li>
                <li><IconCheck size={16} /> Bulk Excel data import & export</li>
                <li><IconCheck size={16} /> Dedicated account manager</li>
              </ul>
              <Link href="/saas/register" className="public-btn-secondary full-width">
                Start Business Plan
              </Link>
            </div>
          </div>
        </div>
      </main>

      <PublicFooter currentLocale="en" />
    </div>
  );
}

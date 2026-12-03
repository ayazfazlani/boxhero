import type { Metadata } from "next";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";
import { PublicPricingGrid } from "@/components/PublicPricingGrid";
import { getPublicPlans, type PublicPlan } from "@/lib/public-plans";
import { getSiteUrl } from "@/lib/site-url";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pricing Plans — Simple & Transparent | POS for Shops",
  description: "Compare POS for Shops plans for retail POS, inventory, barcode scanning, and multi-store management.",
  alternates: { canonical: `${getSiteUrl()}/pricing` },
  openGraph: {
    title: "POS for Shops Plans & Pricing",
    description: "Compare features for retail point-of-sale and inventory plans.",
    url: `${getSiteUrl()}/pricing`,
    type: "website",
  },
};

export default async function PricingPage() {
  let plans: PublicPlan[] = [];
  let loadError = false;
  try {
    plans = await getPublicPlans();
  } catch (error) {
    loadError = true;
    console.error("Failed to load public pricing plans:", error);
  }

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

          <PublicPricingGrid plans={plans} loadError={loadError} />
        </div>
      </main>

      <PublicFooter currentLocale="en" />
    </div>
  );
}

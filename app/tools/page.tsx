import type { Metadata } from "next";
import { PublicFooter } from "@/components/PublicFooter";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicToolsDirectory } from "@/components/PublicToolsDirectory";
import { publicTools } from "@/lib/public-tools";
import { getSiteUrl } from "@/lib/site-url";

export const metadata: Metadata = {
  title: "Free Retail Inventory Tools and Calculators | POS for Shops",
  description: "Use free browser-based retail tools for barcodes, QR codes, pricing, margins, stocktakes, reorder points, and inventory planning.",
  alternates: { canonical: `${getSiteUrl()}/tools` },
  openGraph: {
    title: "Free Retail Inventory Tools | POS for Shops",
    description: "Practical barcode, pricing, and inventory calculators for independent shops and retail teams.",
    url: `${getSiteUrl()}/tools`,
    type: "website",
  },
};

export default function ToolsPage() {
  return (
    <div className="public-root-wrapper">
      <PublicNavbar />
      <main className="public-section public-tools-page">
        <div className="public-container">
          <header className="public-tools-hero">
            <span className="public-section-badge">Free shop tools</span>
            <h1>Practical tools for retail inventory and pricing</h1>
            <p>
              Generate product codes, check a shelf price, estimate a reorder point, or review
              stocktake differences with simple tools made for everyday shop work.
            </p>
            <p>
              Use the calculators for quick planning and double-check important decisions against
              your actual stock records, supplier terms, and local tax rules. Inputs stay in your
              browser; these tools do not create or change inventory in your POS account.
            </p>
          </header>
          <PublicToolsDirectory tools={publicTools} />
          <section className="public-tools-about">
            <h2>Built for common retail tasks</h2>
            <div>
              <article>
                <h3>Identify products</h3>
                <p>Prepare internal SKUs and barcode or QR label files, then use a compatible scanner to inspect the code before it reaches your shelves.</p>
              </article>
              <article>
                <h3>Make pricing checks</h3>
                <p>Estimate gross margin, markup price, discounts, unit costs, and simple tax totals with values you supply.</p>
              </article>
              <article>
                <h3>Plan stock with context</h3>
                <p>Use sales velocity, lead time, stock counts, and incoming quantities to start a replenishment review—not as a substitute for checking physical stock.</p>
              </article>
            </div>
          </section>
          <p className="public-tools-disclaimer">
            These free utilities are planning aids, not accounting, tax, inventory guarantees, or
            professional advice. Confirm prices, counts, tax rates, and supplier information before
            making a business decision.
          </p>
        </div>
      </main>
      <PublicFooter currentLocale="en" />
    </div>
  );
}

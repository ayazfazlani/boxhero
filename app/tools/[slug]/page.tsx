import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PublicFooter } from "@/components/PublicFooter";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicToolCalculator } from "@/components/PublicToolCalculator";
import { getPublicTool, publicToolFaqs, publicTools } from "@/lib/public-tools";
import { getSiteUrl } from "@/lib/site-url";

export function generateStaticParams() {
  return publicTools.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tool = getPublicTool(slug);
  if (!tool) return {};
  const canonical = `${getSiteUrl()}/tools/${tool.slug}`;

  return {
    title: `${tool.name} | Free Retail Tool | POS for Shops`,
    description: tool.metaDescription,
    alternates: { canonical },
    openGraph: {
      title: `${tool.name} | POS for Shops`,
      description: tool.metaDescription,
      url: canonical,
      type: "website",
    },
  };
}

export default async function PublicToolPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tool = getPublicTool(slug);
  if (!tool) notFound();

  const siteUrl = getSiteUrl();
  const toolSchema = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: tool.name,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Any device with a modern web browser",
    description: tool.metaDescription,
    isAccessibleForFree: true,
    url: `${siteUrl}/tools/${tool.slug}`,
    publisher: { "@type": "Organization", name: "POS for Shops", url: siteUrl },
  };
  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: siteUrl },
      { "@type": "ListItem", position: 2, name: "Shop tools", item: `${siteUrl}/tools` },
      { "@type": "ListItem", position: 3, name: tool.name, item: `${siteUrl}/tools/${tool.slug}` },
    ],
  };
  const faqs = publicToolFaqs[tool.slug] ?? [];
  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: { "@type": "Answer", text: faq.answer },
    })),
  };

  return (
    <div className="public-root-wrapper">
      <PublicNavbar />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify([toolSchema, breadcrumbSchema, faqSchema]) }}
      />
      <main className="public-section public-tool-page">
        <div className="public-container">
          <nav className="public-feature-breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span aria-hidden="true">/</span>
            <Link href="/tools">Shop tools</Link><span aria-hidden="true">/</span>
            <span aria-current="page">{tool.name}</span>
          </nav>
          <header className="public-tool-hero">
            <span className="public-section-badge">{tool.category}</span>
            <h1>{tool.name}</h1>
            <p>{tool.intro}</p>
          </header>

          <PublicToolCalculator tool={tool} />

          {tool.formula && (
            <section className="public-tool-method">
              <h2>How this calculation works</h2>
              <p>{tool.formula}</p>
            </section>
          )}

          <section className="public-tool-guide">
            <div>
              <h2>How to use this tool</h2>
              <ol>
                {tool.howTo.map((step) => <li key={step}>{step}</li>)}
              </ol>
            </div>
            <div>
              <h2>Useful for shop tasks like</h2>
              <ul>
                {tool.useCases.map((useCase) => <li key={useCase}>{useCase}</li>)}
              </ul>
            </div>
          </section>

          <section className="public-tool-context">
            <h2>Use the result with your store records</h2>
            <p>
              This tool works only with the values you enter and does not connect to your catalog,
              suppliers, or POS account. Check that your quantities use the same units and your
              prices use a consistent currency and cost basis. For a stock or pricing decision,
              compare the result with current on-hand quantities, confirmed incoming stock, recent
              sales, and supplier terms.
            </p>
            <p>
              These calculations are intended to help with quick operational checks. They do not
              replace a physical stock count, local tax guidance, or accounting advice. Keep a note
              of the period and assumptions used when sharing a result with your team.
            </p>
          </section>

          <section className="public-feature-faq" aria-labelledby="tool-faq-title">
            <header>
              <span className="public-section-badge">Common questions</span>
              <h2 id="tool-faq-title">{tool.name}: FAQs</h2>
              <p>Answers about the method, assumptions, and practical use of this shop tool.</p>
            </header>
            <div>
              {faqs.map((faq) => (
                <details key={faq.question}>
                  <summary>{faq.question}</summary>
                  <p>{faq.answer}</p>
                </details>
              ))}
            </div>
          </section>

          <nav className="public-tool-related" aria-label="Related shop tools">
            <h2>Related free shop tools</h2>
            <div>
              {publicTools.filter((other) => other.slug !== tool.slug && other.category === tool.category)
                .slice(0, 3)
                .map((other) => <Link href={`/tools/${other.slug}`} key={other.slug}>{other.name}</Link>)}
              <Link href="/tools">Browse all 18 tools</Link>
            </div>
          </nav>
          <p className="public-tools-disclaimer">
            Free browser utility by POS for Shops. Verify important results before using them to
            update prices, labels, or stock records.
          </p>
        </div>
      </main>
      <PublicFooter currentLocale="en" />
    </div>
  );
}

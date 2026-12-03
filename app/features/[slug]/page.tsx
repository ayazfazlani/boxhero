import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PublicFooter } from "@/components/PublicFooter";
import { PublicNavbar } from "@/components/PublicNavbar";
import { getPublicFeature, publicFeatures } from "@/lib/public-features";
import { getSiteUrl } from "@/lib/site-url";

export function generateStaticParams() {
  return publicFeatures.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const feature = getPublicFeature(slug);
  if (!feature) return {};

  const canonical = `${getSiteUrl()}/features/${feature.slug}`;
  return {
    title: `${feature.title} | POS for Shops`,
    description: feature.description,
    alternates: { canonical },
    openGraph: {
      title: `${feature.title} | POS for Shops`,
      description: feature.description,
      url: canonical,
      type: "website",
    },
  };
}

export default async function FeaturePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const feature = getPublicFeature(slug);
  if (!feature) notFound();

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: getSiteUrl() },
      { "@type": "ListItem", position: 2, name: "Features", item: `${getSiteUrl()}/#features` },
      { "@type": "ListItem", position: 3, name: feature.title, item: `${getSiteUrl()}/features/${feature.slug}` },
    ],
  };

  return (
    <div className="public-root-wrapper">
      <PublicNavbar />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema) }}
      />
      <main className="public-section public-feature-detail">
        <div className="public-container">
          <nav className="public-feature-breadcrumb" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span aria-hidden="true">/</span>
            <Link href="/#features">Features</Link><span aria-hidden="true">/</span>
            <span aria-current="page">{feature.title}</span>
          </nav>
          <header className="public-feature-hero">
            <span className="public-section-badge">{feature.eyebrow}</span>
            <h1>{feature.title}</h1>
            <p>{feature.intro}</p>
            <Link href="/register" className="public-btn-primary">Start free</Link>
          </header>
          <div className="public-feature-detail-grid">
            {feature.sections.map((section) => (
              <section className="public-feature-detail-card" key={section.title}>
                <h2>{section.title}</h2>
                <p>{section.description}</p>
                <ul>
                  {section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                </ul>
              </section>
            ))}
          </div>
          <article className="public-feature-guide">
            {feature.guideSections.map((section) => (
              <section key={section.title}>
                <h2>{section.title}</h2>
                {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              </section>
            ))}
          </article>
          <section className="public-feature-faq" aria-labelledby="feature-faq-title">
            <header>
              <span className="public-section-badge">Common questions</span>
              <h2 id="feature-faq-title">{feature.title}: FAQs</h2>
              <p>Practical answers to help you decide how this workflow fits your store.</p>
            </header>
            <div>
              {feature.faqs.map((faq) => (
                <details key={faq.question}>
                  <summary>{faq.question}</summary>
                  <p>{faq.answer}</p>
                </details>
              ))}
            </div>
          </section>
          <section className="public-feature-cta">
            <h2>See how POS for Shops fits your retail workflow</h2>
            <p>Compare the available plans or create an account to explore the workspace.</p>
            <div>
              <Link href="/pricing" className="public-btn-secondary">Compare plans</Link>
              <Link href="/register" className="public-btn-primary">Start free</Link>
            </div>
          </section>
          <aside className="public-feature-related">
            <h2>Explore more POS for Shops features</h2>
            <div>
              {publicFeatures.filter((item) => item.slug !== feature.slug).map((item) => (
                <Link href={`/features/${item.slug}`} key={item.slug}>{item.title}</Link>
              ))}
            </div>
          </aside>
        </div>
      </main>
      <PublicFooter currentLocale="en" />
    </div>
  );
}

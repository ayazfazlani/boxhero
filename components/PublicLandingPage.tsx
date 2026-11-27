"use client";

import Link from "next/link";
import { useState } from "react";
import { PublicNavbar } from "@/components/PublicNavbar";
import { PublicFooter } from "@/components/PublicFooter";
import { availableLocales, publicTranslations, type LocaleCode } from "@/lib/locales";
import {
  IconPOS,
  IconStore,
  IconCart,
  IconShoppingBag,
  IconBarcode,
  IconReceipt,
  IconSearch,
  IconPin,
  IconCheck,
  IconEye,
  IconWhatsApp,
  IconLightning,
  IconPackage,
  IconTruck,
  IconBuilding,
  IconChart,
  IconUsers,
  IconGlobe,
  IconSmartphone,
  IconSparkles,
  IconShirt,
  IconLaptop,
  IconPill,
  IconCoffee,
} from "@/components/icons/PublicIcons";

export interface FeaturedStore {
  id: number;
  name: string;
  slug: string;
  business_category: string;
  default_currency: string;
  city: string | null;
  product_count: number;
  description: string | null;
  logo_url: string | null;
}

export interface FeaturedPost {
  id: number;
  title: string;
  slug: string;
  excerpt: string | null;
  featured_image: string | null;
  locale: string;
  views_count: number;
}

export function PublicLandingPage({
  featuredStores = [],
  featuredPosts = [],
}: {
  featuredStores?: FeaturedStore[];
  featuredPosts?: FeaturedPost[];
}) {
  const [currentLocale, setCurrentLocale] = useState<LocaleCode>("en");
  const [pricingCycle, setPricingCycle] = useState<"monthly" | "yearly">("monthly");
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [mockupTab, setMockupTab] = useState<"pos" | "storefront">("pos");

  const t = publicTranslations[currentLocale];
  const isRtl = availableLocales.find((l) => l.code === currentLocale)?.dir === "rtl";

  const faqs = [
    {
      q: "Is there really a free forever plan?",
      a: "Yes! Our Starter plan is 100% free with no expiration date, no trial limits, and no credit card required. You get a complete POS register, inventory management, barcode scanning, and your own public storefront.",
    },
    {
      q: "How does the tenant online storefront work?",
      a: "When you create a store, you instantly get a custom public webshop (e.g., /store/your-shop). You choose which products to make public, and customers can browse, select options, and place orders directly to your dashboard or your WhatsApp.",
    },
    {
      q: "Can I manage multiple locations or warehouses?",
      a: "Yes. POS for Shops supports multi-branch retail. You can track inventory levels at your main store, warehouse, and satellite locations, and record stock transfers between them with automated reconciliation.",
    },
    {
      q: "Can I use physical USB and Bluetooth barcode scanners?",
      a: "Yes! POS for Shops works seamlessly with all standard USB and wireless Bluetooth barcode scanners. Hardware scanners type barcode data directly like a keyboard, immediately finding and adding items to the register without touching the mouse. You can also print barcode labels directly from the system.",
    },
    {
      q: "Does it support receipt thermal printers and cash drawers?",
      a: "Yes! You can print to standard 80mm and 58mm thermal receipt printers (such as Epson, Xprinter, Star Micronics) via USB, network, or Bluetooth. Connected cash drawers kick open automatically when a sale is completed.",
    },
    {
      q: "Does POS for Shops work on mobile phones and tablets?",
      a: "Absolutely. POS for Shops is built as an offline-capable progressive web application (PWA). You can install and use it on any Android or iOS tablet, smartphone, laptop, or desktop computer.",
    },
    {
      q: "How can customers order on WhatsApp?",
      a: "Every product card on your public storefront includes a 1-click 'Order on WhatsApp' button. When clicked, it opens WhatsApp with a pre-formatted message detailing the exact product, variant, quantity, and price.",
    },
  ];

  return (
    <div className={`public-root-wrapper ${isRtl ? "rtl" : "ltr"}`} dir={isRtl ? "rtl" : "ltr"}>
      {/* Navbar */}
      <PublicNavbar currentLocale={currentLocale} onLocaleChange={setCurrentLocale} />

      {/* Hero Section */}
      <section className="public-hero-section">
        <div className="public-hero-glow glow-1" />
        <div className="public-hero-glow glow-2" />
        <div className="public-container public-hero-inner">
          <div className="public-hero-content">
            <div className="public-hero-badge">
              <span>{t.hero.badge}</span>
            </div>
            <h1 className="public-hero-title">
              {t.hero.headline}
            </h1>
            <p className="public-hero-subhead">
              {t.hero.subhead}
            </p>
            <div className="public-hero-actions">
              <Link href="/saas/register" className="public-btn-primary public-btn-lg">
                {t.hero.ctaPrimary}
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </Link>
              <Link href="/stores" className="public-btn-secondary public-btn-lg">
                {t.hero.ctaSecondary}
              </Link>
            </div>
            <p className="public-hero-guarantee">
              {t.hero.noCard}
            </p>
          </div>

          {/* Interactive POS & Storefront Mockup Preview */}
          {/* Interactive POS & Storefront Mockup Preview */}
          <div className="public-hero-mockup-wrapper">
            <div className="public-mockup-card">
              <div className="public-mockup-header">
                <div className="public-mockup-dots">
                  <span className="dot red" />
                  <span className="dot yellow" />
                  <span className="dot green" />
                </div>
                <div className="public-mockup-tabs">
                  <button
                    type="button"
                    className={`public-mockup-tab ${mockupTab === "pos" ? "active" : ""}`}
                    onClick={() => setMockupTab("pos")}
                  >
                    <IconPOS size={13} /> POS Register
                  </button>
                  <button
                    type="button"
                    className={`public-mockup-tab ${mockupTab === "storefront" ? "active" : ""}`}
                    onClick={() => setMockupTab("storefront")}
                  >
                    <IconStore size={13} /> Live Storefront
                  </button>
                </div>
                <div className="public-mockup-status">
                  <span className="mockup-online-dot" /> Online
                </div>
              </div>

              {mockupTab === "pos" ? (
                <div className="public-mockup-body">
                  <div className="public-mockup-pos">
                    <div className="public-mockup-pos-head">
                      <div>
                        <strong>Quick POS Register</strong>
                        <small className="muted">Order #POS-8492 · Register 01</small>
                      </div>
                      <span className="public-tag-green">
                        <IconBarcode size={12} /> Barcode Active
                      </span>
                    </div>

                    <div className="public-mockup-search-sim">
                      <IconSearch size={14} />
                      <span>Scan barcode with USB scanner or enter name (F2)…</span>
                      <kbd className="mockup-kbd">ENTER</kbd>
                    </div>

                    <div className="public-mockup-pos-items">
                      <div className="public-mockup-item">
                        <div className="item-icon-box">
                          <IconShirt size={18} />
                        </div>
                        <div className="item-details">
                          <strong className="item-name">Cotton Crewneck T-Shirt</strong>
                          <span className="item-sub">SKU: 12323111 · Size: L · Black</span>
                        </div>
                        <div className="item-pricing">
                          <strong className="item-price">Rs. 2,500</strong>
                          <span className="item-qty">Qty: 1</span>
                        </div>
                      </div>

                      <div className="public-mockup-item">
                        <div className="item-icon-box">
                          <IconPackage size={18} />
                        </div>
                        <div className="item-details">
                          <strong className="item-name">Slim Fit Denim Jeans</strong>
                          <span className="item-sub">SKU: 123232 · Waist: 32 · Blue</span>
                        </div>
                        <div className="item-pricing">
                          <strong className="item-price">Rs. 3,800</strong>
                          <span className="item-qty">Qty: 1</span>
                        </div>
                      </div>

                      <div className="public-mockup-item">
                        <div className="item-icon-box">
                          <IconSparkles size={18} />
                        </div>
                        <div className="item-details">
                          <strong className="item-name">Lattafa Body Spray 200ml</strong>
                          <span className="item-sub">SKU: 1701650 · Fragrance EDP</span>
                        </div>
                        <div className="item-pricing">
                          <strong className="item-price">Rs. 1,650</strong>
                          <span className="item-qty">Qty: 1</span>
                        </div>
                      </div>
                    </div>

                    <div className="public-mockup-summary">
                      <div className="summary-row">
                        <span>Subtotal (3 items)</span>
                        <span>Rs. 7,950</span>
                      </div>
                      <div className="summary-row">
                        <span>Sales Tax (0%)</span>
                        <span className="text-green">Rs. 0</span>
                      </div>
                      <div className="public-mockup-total">
                        <span>Grand Total</span>
                        <strong>Rs. 7,950</strong>
                      </div>
                    </div>

                    <div className="public-mockup-actions-grid">
                      <button type="button" className="public-mockup-btn">
                        <IconLightning size={15} /> Instant Cash Checkout
                      </button>
                      <button type="button" className="public-mockup-btn-secondary">
                        <IconReceipt size={15} /> Thermal Print
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="public-mockup-body">
                  <div className="public-mockup-storefront">
                    <div className="public-mockup-store-head">
                      <div className="store-avatar">J</div>
                      <div className="store-head-info">
                        <div className="store-title-badge">
                          <strong>J Mart Official Store</strong>
                          <span className="storefront-status-badge">
                            <IconCheck size={11} /> Verified
                          </span>
                        </div>
                        <small className="muted">Multan Branch · /store/j-mart-official</small>
                      </div>
                    </div>

                    <div className="public-mockup-store-banner">
                      <span>Summer Mega Sale · 20% OFF Everything</span>
                    </div>

                    <div className="public-mockup-store-cards">
                      <div className="public-mini-product">
                        <div className="mini-prod-img">
                          <IconShirt size={18} />
                        </div>
                        <div className="mini-prod-info">
                          <strong>Polo Shirt Casual</strong>
                          <span>Rs. 1,800</span>
                        </div>
                        <button type="button" className="mini-whatsapp-btn">
                          <IconWhatsApp size={13} /> WhatsApp
                        </button>
                      </div>

                      <div className="public-mini-product">
                        <div className="mini-prod-img">
                          <IconPackage size={18} />
                        </div>
                        <div className="mini-prod-info">
                          <strong>Gents Slip-on Crocs</strong>
                          <span>Rs. 2,200</span>
                        </div>
                        <button type="button" className="mini-whatsapp-btn">
                          <IconWhatsApp size={13} /> WhatsApp
                        </button>
                      </div>

                      <div className="public-mini-product">
                        <div className="mini-prod-img">
                          <IconShoppingBag size={18} />
                        </div>
                        <div className="mini-prod-info">
                          <strong>Embroidered Baseball Cap</strong>
                          <span>Rs. 850</span>
                        </div>
                        <button type="button" className="mini-whatsapp-btn">
                          <IconWhatsApp size={13} /> WhatsApp
                        </button>
                      </div>
                    </div>

                    <div className="public-mockup-store-checkout-box">
                      <div className="store-cart-peek">
                        <span>Cart: 1 item (Rs. 1,800)</span>
                        <span className="store-delivery-note">
                          <IconTruck size={13} /> Same Day Delivery
                        </span>
                      </div>
                      <Link href="/stores" className="public-mockup-btn">
                        View Customer Storefront →
                      </Link>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Stats Row */}
        <div className="public-container">
          <div className="public-stats-grid">
            <div className="public-stat-item">
              <strong>35+</strong>
              <span>{t.stats.stores}</span>
            </div>
            <div className="public-stat-item">
              <strong>4,500+</strong>
              <span>{t.stats.products}</span>
            </div>
            <div className="public-stat-item">
              <strong>99.9%</strong>
              <span>{t.stats.uptime}</span>
            </div>
            <div className="public-stat-item">
              <strong>&lt; 50ms</strong>
              <span>{t.stats.support}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Industry Verticals */}
      <section className="public-section public-industries-section">
        <div className="public-container">
          <div className="public-section-head">
            <span className="public-section-badge">Industry Tailored</span>
            <h2>{t.categories.title}</h2>
            <p>{t.categories.subtitle}</p>
          </div>

          <div className="public-industries-grid">
            <div className="public-industry-card">
              <div className="industry-icon">
                <IconCart size={22} />
              </div>
              <h3>{t.categories.general}</h3>
              <p>Quick barcode scanning, multiple registers, wholesale/retail pricing tiers, and daily cash-drawer balancing.</p>
              <Link href="/stores?category=general_retail" className="industry-link">Explore general stores →</Link>
            </div>

            <div className="public-industry-card">
              <div className="industry-icon">
                <IconShirt size={22} />
              </div>
              <h3>{t.categories.clothing}</h3>
              <p>Color, size, and material matrix variants. Track fashion apparel stock across boutique branches with photo catalogs.</p>
              <Link href="/stores?category=clothing" className="industry-link">Explore fashion boutiques →</Link>
            </div>

            <div className="public-industry-card">
              <div className="industry-icon">
                <IconLaptop size={22} />
              </div>
              <h3>{t.categories.electronics}</h3>
              <p>Serial number & IMEI tracking, warranty records, supplier POs, and technical accessories inventory.</p>
              <Link href="/stores?category=electronics" className="industry-link">Explore tech shops →</Link>
            </div>

            <div className="public-industry-card">
              <div className="industry-icon">
                <IconSmartphone size={22} />
              </div>
              <h3>{t.categories.mobile}</h3>
              <p>Device intake, repair service job tickets, spare parts consumption, and accessories counter sales.</p>
              <Link href="/stores?category=mobile" className="industry-link">Explore mobile stores →</Link>
            </div>

            <div className="public-industry-card">
              <div className="industry-icon">
                <IconPill size={22} />
              </div>
              <h3>{t.categories.pharmacy}</h3>
              <p>Medicine batch numbers, lot expiry dates, prescription verification flags, and generic substitution lookup.</p>
              <Link href="/stores?category=pharmacy" className="industry-link">Explore pharmacies →</Link>
            </div>

            <div className="public-industry-card">
              <div className="industry-icon">
                <IconCoffee size={22} />
              </div>
              <h3>{t.categories.hotel}</h3>
              <p>Room inventory, guest check-in/checkout, mini-bar stock tracking, and hospitality POS amenities.</p>
              <Link href="/stores?category=hotel" className="industry-link">Explore hotels →</Link>
            </div>
          </div>
        </div>
      </section>

      {/* Core Features */}
      <section className="public-section public-features-section" id="features">
        <div className="public-container">
          <div className="public-section-head">
            <span className="public-section-badge">Platform Highlights</span>
            <h2>{t.features.title}</h2>
            <p>{t.features.subtitle}</p>
          </div>

          <div className="public-features-grid">
            <div className="public-feature-card">
              <div className="feature-icon-box">
                <IconLightning size={24} />
              </div>
              <h3>{t.features.posTitle}</h3>
              <p>{t.features.posDesc}</p>
            </div>

            <div className="public-feature-card">
              <div className="feature-icon-box">
                <IconBuilding size={24} />
              </div>
              <h3>{t.features.inventoryTitle}</h3>
              <p>{t.features.inventoryDesc}</p>
            </div>

            <div className="public-feature-card">
              <div className="feature-icon-box">
                <IconGlobe size={24} />
              </div>
              <h3>{t.features.storefrontTitle}</h3>
              <p>{t.features.storefrontDesc}</p>
            </div>

            <div className="public-feature-card">
              <div className="feature-icon-box">
                <IconChart size={24} />
              </div>
              <h3>{t.features.analyticsTitle}</h3>
              <p>{t.features.analyticsDesc}</p>
            </div>

            <div className="public-feature-card">
              <div className="feature-icon-box">
                <IconUsers size={24} />
              </div>
              <h3>{t.features.teamTitle}</h3>
              <p>{t.features.teamDesc}</p>
            </div>

            <div className="public-feature-card">
              <div className="feature-icon-box">
                <IconSmartphone size={24} />
              </div>
              <h3>{t.features.devicesTitle}</h3>
              <p>{t.features.devicesDesc}</p>
            </div>
          </div>
        </div>
      </section>

      {/* Live Tenant Stores Spotlight */}
      {featuredStores.length > 0 && (
        <section className="public-section public-stores-spotlight">
          <div className="public-container">
            <div className="public-section-head">
              <span className="public-section-badge">{t.storesSection.badge}</span>
              <h2>{t.storesSection.title}</h2>
              <p>{t.storesSection.subtitle}</p>
            </div>

            <div className="public-stores-grid">
              {featuredStores.slice(0, 6).map((store) => (
                <article key={store.id} className="public-store-card">
                  <div className="store-card-header">
                    <div className="store-avatar">
                      {store.name.charAt(0).toUpperCase()}
                    </div>
                    <div className="store-meta">
                      <h3>{store.name}</h3>
                      <span className="store-cat-badge">
                        {store.city ? `${store.city} · ` : ""}{store.business_category}
                      </span>
                    </div>
                  </div>
                  <p className="store-desc">
                    {store.description || "Browse live products, check in-store stock, and order directly online."}
                  </p>
                  <div className="store-card-footer">
                    <span className="store-items-count">
                      <strong>{store.product_count}</strong> {t.storesSection.itemsCount}
                    </span>
                    <Link href={`/store/${store.slug}`} className="public-store-btn">
                      {t.storesSection.visitStore} →
                    </Link>
                  </div>
                </article>
              ))}
            </div>

            <div className="public-center-action">
              <Link href="/stores" className="public-btn-secondary">
                {t.storesSection.viewAll} →
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Pricing Section */}
      <section className="public-section public-pricing-section" id="pricing">
        <div className="public-container">
          <div className="public-section-head">
            <span className="public-section-badge">{t.pricingSection.badge}</span>
            <h2>{t.pricingSection.title}</h2>
            <p>{t.pricingSection.subtitle}</p>

            <div className="public-pricing-toggle">
              <button
                type="button"
                className={pricingCycle === "monthly" ? "active" : ""}
                onClick={() => setPricingCycle("monthly")}
              >
                Monthly Billing
              </button>
              <button
                type="button"
                className={pricingCycle === "yearly" ? "active" : ""}
                onClick={() => setPricingCycle("yearly")}
              >
                Yearly Billing <span className="discount-tag">Save 20%</span>
              </button>
            </div>
          </div>

          <div className="public-pricing-grid">
            {/* Free Starter */}
            <div className="public-pricing-card">
              <div className="pricing-card-head">
                <h3>{t.pricingSection.free}</h3>
                <p>Everything you need to run your first store without monthly costs.</p>
                <div className="pricing-price">
                  <strong>$0</strong>
                  <span>{t.pricingSection.perMonth}</span>
                </div>
              </div>
              <ul className="pricing-features">
                <li><IconCheck size={16} /> 1 Store with POS terminal</li>
                <li><IconCheck size={16} /> 1 Inventory location</li>
                <li><IconCheck size={16} /> Up to 1,000 products</li>
                <li><IconCheck size={16} /> Unlimited billing & receipts</li>
                <li><IconCheck size={16} /> Online customer storefront</li>
                <li><IconCheck size={16} /> Direct WhatsApp ordering</li>
                <li><IconCheck size={16} /> Basic sales analytics</li>
              </ul>
              <Link href="/saas/register" className="public-btn-secondary full-width">
                {t.pricingSection.getStarted} Free
              </Link>
            </div>

            {/* Growth Plan (Popular) */}
            <div className="public-pricing-card popular">
              <div className="popular-badge">Most Popular for Multi-Store</div>
              <div className="pricing-card-head">
                <h3>{t.pricingSection.growth}</h3>
                <p>For growing retailers scaling across multiple branches.</p>
                <div className="pricing-price">
                  <strong>{pricingCycle === "monthly" ? "$19" : "$15"}</strong>
                  <span>{t.pricingSection.perMonth}</span>
                </div>
              </div>
              <ul className="pricing-features">
                <li><IconCheck size={16} /> Up to 5 Stores</li>
                <li><IconCheck size={16} /> 5 Inventory locations & warehouses</li>
                <li><IconCheck size={16} /> Up to 15,000 products</li>
                <li><IconCheck size={16} /> Inter-branch stock transfers</li>
                <li><IconCheck size={16} /> Barcode scanner & label printing</li>
                <li><IconCheck size={16} /> Granular team permissions & cashier logs</li>
                <li><IconCheck size={16} /> Profit & loss gross margin reports</li>
                <li><IconCheck size={16} /> Priority support</li>
              </ul>
              <Link href="/saas/register" className="public-btn-primary full-width">
                {t.pricingSection.getStarted} Growth
              </Link>
            </div>

            {/* Business Plan */}
            <div className="public-pricing-card">
              <div className="pricing-card-head">
                <h3>{t.pricingSection.business}</h3>
                <p>Enterprise power for large chains and wholesale distributors.</p>
                <div className="pricing-price">
                  <strong>{pricingCycle === "monthly" ? "$49" : "$39"}</strong>
                  <span>{t.pricingSection.perMonth}</span>
                </div>
              </div>
              <ul className="pricing-features">
                <li><IconCheck size={16} /> Unlimited Stores & branches</li>
                <li><IconCheck size={16} /> Unlimited Inventory locations</li>
                <li><IconCheck size={16} /> Unlimited Products & variants</li>
                <li><IconCheck size={16} /> Custom domain support</li>
                <li><IconCheck size={16} /> Advanced audit trails & fraud detection</li>
                <li><IconCheck size={16} /> API integrations & bulk import/export</li>
                <li><IconCheck size={16} /> Dedicated account manager</li>
              </ul>
              <Link href="/saas/register" className="public-btn-secondary full-width">
                {t.pricingSection.getStarted} Business
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Latest Blog Articles */}
      {featuredPosts.length > 0 && (
        <section className="public-section public-blog-section" id="blog">
          <div className="public-container">
            <div className="public-section-head">
              <span className="public-section-badge">{t.blogSection.badge}</span>
              <h2>{t.blogSection.title}</h2>
              <p>{t.blogSection.subtitle}</p>
            </div>

            <div className="public-blog-grid">
              {featuredPosts.slice(0, 3).map((post) => (
                <article key={post.id} className="public-blog-card">
                  <div className="blog-card-top">
                    <span className="blog-locale-tag">{post.locale.toUpperCase()}</span>
                    <span className="blog-views">
                      <IconEye size={13} /> {post.views_count} views
                    </span>
                  </div>
                  <h3>
                    <Link href={`/blog/${post.slug}`}>{post.title}</Link>
                  </h3>
                  <p>{post.excerpt || post.title}</p>
                  <div className="blog-card-footer">
                    <Link href={`/blog/${post.slug}`} className="blog-read-link">
                      {t.blogSection.readMore} →
                    </Link>
                  </div>
                </article>
              ))}
            </div>

            <div className="public-center-action">
              <Link href="/blog" className="public-btn-secondary">
                {t.blogSection.viewAll} →
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* FAQ Section */}
      <section className="public-section public-faq-section">
        <div className="public-container max-w-3xl">
          <div className="public-section-head">
            <span className="public-section-badge">FAQ</span>
            <h2>Frequently Asked Questions</h2>
            <p>Everything you need to know about POS for Shops and online storefronts.</p>
          </div>

          <div className="public-faq-list">
            {faqs.map((faq, idx) => (
              <div key={idx} className={`public-faq-item ${openFaq === idx ? "open" : ""}`}>
                <button
                  type="button"
                  className="public-faq-question"
                  onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                  aria-expanded={openFaq === idx}
                >
                  <span>{faq.q}</span>
                  <span className="faq-toggle-icon">{openFaq === idx ? "−" : "+"}</span>
                </button>
                {openFaq === idx && (
                  <div className="public-faq-answer">
                    <p>{faq.a}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Banner */}
      <section className="public-cta-banner-section">
        <div className="public-container">
          <div className="public-cta-banner">
            <h2>Ready to transform your retail and inventory operations?</h2>
            <p>Join dozens of businesses using Stockify to speed up checkouts, eliminate stock errors, and sell online.</p>
            <div className="public-cta-banner-actions">
              <Link href="/saas/register" className="public-btn-primary public-btn-lg">
                Create Your Free Account Now
              </Link>
              <Link href="/stores" className="public-btn-ghost public-btn-lg">
                Browse Live Stores
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <PublicFooter currentLocale={currentLocale} />
    </div>
  );
}

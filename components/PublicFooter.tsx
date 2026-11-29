import Link from "next/link";
import { type LocaleCode, publicTranslations } from "@/lib/locales";
import { blogIndexPath, blogPostPath } from "@/lib/blog-paths";
import { IconLock, IconLightning, IconSmartphone } from "@/components/icons/PublicIcons";

export function PublicFooter({ currentLocale = "en" }: { currentLocale?: LocaleCode }) {
  const t = publicTranslations[currentLocale];

  return (
    <footer className="public-footer">
      <div className="public-container">
        <div className="public-footer-inner">
          {/* Brand & Mission */}
          <div className="public-footer-col brand-col">
            <Link href="/" className="public-navbar-brand">
              <div className="public-logo-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                  <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
                  <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
                  <line x1="12" y1="22.08" x2="12" y2="12" />
                </svg>
              </div>
              <div className="public-brand-text">
                <strong>POS for Shops</strong>
                <span className="public-brand-badge">Cloud POS</span>
              </div>
            </Link>
            <p className="public-footer-bio">
              Modern cloud point-of-sale, multi-branch inventory tracking, hardware barcode scanning, and instant customer webshops for growing retail shops.
            </p>
            <div className="public-footer-badges">
              <span className="public-badge-pill">
                <IconLock size={12} /> SOC2 Compliant
              </span>
              <span className="public-badge-pill">
                <IconLightning size={12} /> 99.9% Uptime
              </span>
              <span className="public-badge-pill">
                <IconSmartphone size={12} /> PWA Offline Ready
              </span>
            </div>
          </div>

          {/* Product Solutions */}
          <div className="public-footer-col">
            <h5>Industry Solutions</h5>
            <ul>
              <li><Link href="/stores?category=general_retail">{t.categories.general}</Link></li>
              <li><Link href="/stores?category=clothing">{t.categories.clothing}</Link></li>
              <li><Link href="/stores?category=electronics">{t.categories.electronics}</Link></li>
              <li><Link href="/stores?category=mobile">{t.categories.mobile}</Link></li>
              <li><Link href="/stores?category=pharmacy">{t.categories.pharmacy}</Link></li>
              <li><Link href="/stores?category=hotel">{t.categories.hotel}</Link></li>
            </ul>
          </div>

          {/* Platform Features */}
          <div className="public-footer-col">
            <h5>Platform</h5>
            <ul>
              <li><Link href="/#features">High-Speed POS Register</Link></li>
              <li><Link href="/#features">Multi-Location Inventory</Link></li>
              <li><Link href="/#features">Barcode Scanning & Labels</Link></li>
              <li><Link href="/stores">Turnkey Public Storefronts</Link></li>
              <li><Link href="/pricing">Pricing Plans & Free Tier</Link></li>
              <li><Link href="/register">Open Business Account</Link></li>
            </ul>
          </div>

          {/* Resources & SEO */}
          <div className="public-footer-col">
            <h5>Resources & Guides</h5>
            <ul>
              <li><Link href={blogIndexPath(currentLocale)}>Retail & POS Blog</Link></li>
              <li><Link href={blogPostPath(currentLocale, "inventory-management-for-small-business-owners-2026")}>Inventory Management Guide</Link></li>
              <li><Link href={blogPostPath(currentLocale, "mobile-pos-system-the-ultimate-guide-for-small-businesses-restaurants-and-more-2026")}>Mobile POS Playbook</Link></li>
              <li><Link href={blogPostPath(currentLocale, "best-pos-system-for-small-business-how-to-choose-the-right-one-in-2026")}>Best POS Systems 2026</Link></li>
              <li><Link href="/stores">Public Stores Directory</Link></li>
              <li><Link href="/sitemap.xml">XML Sitemap</Link></li>
            </ul>
          </div>

          {/* Company & Legal */}
          <div className="public-footer-col">
            <h5>Legal & Support</h5>
            <ul>
              <li><Link href="/privacy">Privacy Policy</Link></li>
              <li><Link href="/terms">Terms of Service</Link></li>
              <li><Link href="/refund">Refund Policy</Link></li>
              <li><Link href="/login">Sign in to Store</Link></li>
              <li><Link href="/platform-admin">Platform Super Admin</Link></li>
            </ul>
          </div>
        </div>

        <div className="public-footer-bottom">
          <div className="public-footer-bottom-inner">
            <p>© {new Date().getFullYear()} POS for Shops Inc. All rights reserved. Built for retailers, wholesalers, and multi-branch businesses.</p>
            <div className="public-footer-langs">
              <span>Languages:</span>
              <Link href="/">English</Link> · 
              <Link href="/#es">Español</Link> · 
              <Link href="/#ar">العربية</Link> · 
              <Link href="/#fr">Français</Link> · 
              <Link href="/#ur">اردو</Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

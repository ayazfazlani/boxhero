import Link from "next/link";
import { type LocaleCode, publicTranslations } from "@/lib/locales";
import { blogIndexPath } from "@/lib/blog-paths";
import { IconSmartphone, IconWhatsApp } from "@/components/icons/PublicIcons";
import { supportWhatsAppDisplayPhone, supportWhatsAppUrl } from "@/lib/support-contact";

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
              Modern cloud point-of-sale, multi-branch inventory tracking, barcode product tools, and instant customer webshops for growing retail shops.
            </p>
            <div className="public-footer-badges">
              <span className="public-badge-pill">
                <IconSmartphone size={12} /> Installable PWA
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
              <li><Link href="/tools">Free Retail Inventory Tools</Link></li>
              <li><Link href="/tools/barcode-generator">Barcode Generator</Link></li>
              <li><Link href="/tools/qr-code-generator">QR Code Generator</Link></li>
              <li><Link href="/pricing">Pricing Plans & Free Tier</Link></li>
              <li><Link href="/register">Open Business Account</Link></li>
            </ul>
          </div>

          {/* Resources & SEO */}
          <div className="public-footer-col">
            <h5>Resources & Guides</h5>
            <ul>
              <li><Link href={blogIndexPath(currentLocale)}>Retail & POS Blog</Link></li>
              <li><Link href={blogIndexPath(currentLocale)}>Browse inventory and POS guides</Link></li>
              <li><Link href="/stores">Public Stores Directory</Link></li>
              <li><Link href="/sitemap.xml">XML Sitemap</Link></li>
            </ul>
          </div>

          {/* Company & Legal */}
          <div className="public-footer-col">
            <h5>Support & Legal</h5>
            <p className="public-footer-support-copy">
              Need help or a custom solution? Chat with our team on WhatsApp.
            </p>
            <a
              className="public-footer-whatsapp"
              href={supportWhatsAppUrl("Hello POS for Shops, I need support or would like to discuss a custom solution.")}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Contact POS for Shops support on WhatsApp at ${supportWhatsAppDisplayPhone}`}
            >
              <IconWhatsApp size={18} />
              <span>{supportWhatsAppDisplayPhone}</span>
            </a>
            <ul>
              <li><Link href="/support">Support center</Link></li>
              <li><Link href="/privacy">Privacy Policy</Link></li>
              <li><Link href="/terms">Terms of Service</Link></li>
              <li><Link href="/refund">Refund Policy</Link></li>
              <li><Link href="/login">Sign in to Store</Link></li>
            </ul>
          </div>
        </div>

        <div className="public-footer-bottom">
          <div className="public-footer-bottom-inner">
            <p>© {new Date().getFullYear()} POS for Shops. Built for retailers, wholesalers, and multi-branch businesses.</p>
            <div className="public-footer-langs">
              <span>Languages:</span>
              <Link href="/en/blog">English</Link> ·
              <Link href="/es/blog">Español</Link> ·
              <Link href="/ar/blog">العربية</Link> ·
              <Link href="/fr/blog">Français</Link> ·
              <Link href="/ur/blog">اردو</Link>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}

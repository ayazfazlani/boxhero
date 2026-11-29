"use client";

import Link from "next/link";
import { useState } from "react";
import { availableLocales, publicTranslations, type LocaleCode } from "@/lib/locales";
import { blogIndexPath } from "@/lib/blog-paths";
import { LocaleFlag } from "@/components/icons/PublicIcons";

export function PublicNavbar({
  initialLocale = "en",
  currentLocale: controlledLocale,
  onLocaleChange,
}: {
  initialLocale?: LocaleCode;
  currentLocale?: LocaleCode;
  onLocaleChange?: (locale: LocaleCode) => void;
}) {
  const [internalLocale, setInternalLocale] = useState<LocaleCode>(initialLocale);
  const currentLocale = controlledLocale ?? internalLocale;
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [localeDropdownOpen, setLocaleDropdownOpen] = useState(false);
  const t = publicTranslations[currentLocale].nav;
  const activeLocaleInfo = availableLocales.find((l) => l.code === currentLocale) ?? availableLocales[0];

  const handleSelectLocale = (code: LocaleCode) => {
    setInternalLocale(code);
    onLocaleChange?.(code);
    setLocaleDropdownOpen(false);
  };

  return (
    <header className="public-navbar">
      <div className="public-container public-navbar-inner">
        {/* Brand */}
        <Link href="/" className="public-navbar-brand">
          <div className="public-logo-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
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

        {/* Desktop Navigation Links */}
        <nav className="public-nav-links" aria-label="Main Navigation">
          <Link href="/#features" className="public-nav-link">{t.features}</Link>
          <Link href="/stores" className="public-nav-link">{t.stores}</Link>
          <Link href="/pricing" className="public-nav-link">{t.pricing}</Link>
          <Link href={blogIndexPath(currentLocale)} className="public-nav-link">{t.blog}</Link>
        </nav>

        {/* Right Side Actions: Language Selector + Auth CTA */}
        <div className="public-nav-actions">
          {/* Language Dropdown */}
          <div className="public-locale-dropdown-wrapper">
            <button
              type="button"
              className="public-locale-btn"
              onClick={() => setLocaleDropdownOpen(!localeDropdownOpen)}
              aria-label="Change language"
              aria-expanded={localeDropdownOpen}
            >
              <LocaleFlag code={activeLocaleInfo.code} size={18} />
              <span className="public-locale-name">{activeLocaleInfo.nativeName}</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>

            {localeDropdownOpen && (
              <div className="public-locale-menu">
                {availableLocales.map((locale) => (
                  <button
                    key={locale.code}
                    type="button"
                    className={`public-locale-item ${currentLocale === locale.code ? "active" : ""}`}
                    onClick={() => handleSelectLocale(locale.code)}
                  >
                    <LocaleFlag code={locale.code} size={18} />
                    <span>{locale.nativeName}</span>
                    <small className="muted">{locale.name}</small>
                  </button>
                ))}
              </div>
            )}
          </div>

          <Link href="/login" className="public-btn-ghost">
            {t.login}
          </Link>
          <Link href="/register" className="public-btn-primary">
            {t.startFree}
          </Link>

          {/* Mobile Menu Button */}
          <button
            type="button"
            className="public-mobile-toggle"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle mobile menu"
          >
            {mobileMenuOpen ? (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            ) : (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="public-mobile-drawer">
          <nav className="public-mobile-nav">
            <Link href="/#features" onClick={() => setMobileMenuOpen(false)}>{t.features}</Link>
            <Link href="/stores" onClick={() => setMobileMenuOpen(false)}>{t.stores}</Link>
            <Link href="/pricing" onClick={() => setMobileMenuOpen(false)}>{t.pricing}</Link>
            <Link href={blogIndexPath(currentLocale)} onClick={() => setMobileMenuOpen(false)}>{t.blog}</Link>
            <div className="public-mobile-divider" />
            <Link href="/login" className="public-mobile-login" onClick={() => setMobileMenuOpen(false)}>{t.login}</Link>
            <Link href="/register" className="public-btn-primary" onClick={() => setMobileMenuOpen(false)}>{t.startFree}</Link>
          </nav>
        </div>
      )}
    </header>
  );
}

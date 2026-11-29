import { availableLocales, type LocaleCode } from "@/lib/locales";

const localeSet = new Set(availableLocales.map((locale) => locale.code));

export function isBlogLocale(value: string): value is LocaleCode {
  return localeSet.has(value as LocaleCode);
}

export function normalizeBlogLocale(value: string | null | undefined): LocaleCode {
  if (value && isBlogLocale(value)) return value;
  return "en";
}

export function blogIndexPath(locale: string = "en", query?: Record<string, string | undefined>) {
  const lang = normalizeBlogLocale(locale);
  const params = new URLSearchParams();
  if (query) {
    for (const [key, entry] of Object.entries(query)) {
      if (entry) params.set(key, entry);
    }
  }
  const qs = params.toString();
  return qs ? `/${lang}/blog?${qs}` : `/${lang}/blog`;
}

export function blogPostPath(locale: string, slug: string) {
  return `/${normalizeBlogLocale(locale)}/blog/${slug}`;
}

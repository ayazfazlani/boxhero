/**
 * Public site origin from env. Prefer APP_URL; fall back to NEXT_PUBLIC_APP_URL.
 */
export function getSiteUrl(): string {
  const configured =
    process.env.APP_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    "";

  if (!configured) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("APP_URL (or NEXT_PUBLIC_APP_URL) must be configured.");
    }
    return "http://localhost:3000";
  }

  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    throw new Error("APP_URL must be a valid absolute URL.");
  }

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("APP_URL must use HTTP or HTTPS.");
  }

  return url.origin;
}

export function absoluteUrl(pathname: string): string {
  const base = getSiteUrl();
  const path = pathname.startsWith("/") ? pathname : `/${pathname}`;
  return `${base}${path}`;
}

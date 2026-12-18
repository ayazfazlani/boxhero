import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["cloudinary"],
  async redirects() {
    return [
      // Legacy /saas public URLs → professional paths
      { source: "/saas/login", destination: "/login", permanent: true },
      { source: "/saas/register", destination: "/register", permanent: true },
      { source: "/saas/verify", destination: "/verify", permanent: true },
      { source: "/saas/super-admin", destination: "/platform-admin", permanent: true },
      // Legacy workspace under /saas → /app
      { source: "/saas", destination: "/app", permanent: true },
      { source: "/saas/:path*", destination: "/app/:path*", permanent: true },
      // Preserve old marketing blog URLs as /{locale}/blog/...
      { source: "/blog", destination: "/en/blog", permanent: true },
      { source: "/blog/:slug", destination: "/en/blog/:slug", permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
};

export default nextConfig;

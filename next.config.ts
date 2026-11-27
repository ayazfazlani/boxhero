import { get, all, run, transaction } from '@/lib/db';
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: [],
  async redirects() {
    return [
      {
        source: "/login",
        destination: "/saas/login",
        permanent: false,
      },
      {
        source: "/register",
        destination: "/saas/register",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
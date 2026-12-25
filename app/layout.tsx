import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";
import PwaRegister from "@/components/PwaRegister";
import OfflineStatus from "@/components/OfflineStatus";
import { WhatsAppSupportButton } from "@/components/WhatsAppSupportButton";

export const viewport: Viewport = {
  themeColor: "#157b55",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  title: "POS for Shops | Inventory",
  description: "POS for Shops inventory, stock, transactions, and analytics management.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "POS for Shops",
  },
  icons: {
    icon: [
      { url: "/icons/ios/32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/android/android-launchericon-192-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/android/android-launchericon-512-512.png", sizes: "512x512", type: "image/png" },
      { url: "/favicon.ico", sizes: "any" },
    ],
    apple: [
      { url: "/icons/ios/180.png", sizes: "180x180", type: "image/png" },
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="apple-touch-icon" href="/icons/ios/180.png" />
        <Script
          src="https://static.cloudflareinsights.com/beacon.min.js"
          strategy="afterInteractive"
          data-cf-beacon='{"token": "d320689cf5854cdda46c7cc99f846117"}'
        />
      </head>
      <body>
        <PwaRegister />
        <OfflineStatus />
        {children}
        <WhatsAppSupportButton />
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import { Alexandria } from "next/font/google";
import { headers } from "next/headers";
import { getSiteOrigin } from "@/features/auth/site-url";
import { copy, isLocale, defaultLocale } from "@/lib/i18n";
import "@/styles/globals.css";
import { MarketingScripts } from "@/components/analytics/marketing-scripts";

const alexandria = Alexandria({
  subsets: ["arabic", "latin"],
  variable: "--font-alexandria",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(getSiteOrigin()),
  title: {
    default: "Scrub Vibe Egypt — Premium medical scrubs",
    template: "%s — Scrub Vibe Egypt",
  },
  description:
    "Premium medical scrubs and lab coats made in Egypt for comfort, movement and a precise fit.",
  openGraph: {
    type: "website",
    siteName: "Scrub Vibe",
    images: [
      {
        url: "/opengraph-image",
        width: 1200,
        height: 630,
        alt: "Scrub Vibe — Confidence for every shift",
      },
    ],
  },
  twitter: { card: "summary_large_image", images: ["/opengraph-image"] },
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const requestedLocale = (await headers()).get("x-scrub-vibe-locale");
  const locale =
    requestedLocale && isLocale(requestedLocale) ? requestedLocale : defaultLocale;

  return (
    <html className={alexandria.variable} lang={locale} dir={copy[locale].dir} data-scroll-behavior="smooth">
      <body><MarketingScripts />{children}</body>
    </html>
  );
}

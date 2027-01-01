import type { Metadata } from "next";
import { Alexandria } from "next/font/google";
import { headers } from "next/headers";
import "@/styles/globals.css";
import { getSiteOrigin } from "@/features/auth/site-url";
import { copy, isLocale, defaultLocale } from "@/lib/i18n";

const alexandria = Alexandria({
  subsets: ["arabic", "latin"],
  variable: "--font-alexandria",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(getSiteOrigin()),
  title: "Scrub Vibe · Administration",
  robots: { index: false, follow: false },
};

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const requestedLocale = (await headers()).get("x-scrub-vibe-locale");
  const locale =
    requestedLocale && isLocale(requestedLocale) ? requestedLocale : defaultLocale;

  return (
    <html className={alexandria.variable} lang={locale} dir={copy[locale].dir} data-scroll-behavior="smooth">
      <body>{children}</body>
    </html>
  );
}

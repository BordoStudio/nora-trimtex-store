import type { Metadata } from "next";
import "./globals.css";
import "./living.css";
import "./store.css";
import { siteUrl } from "@/lib/site";
import { ScrollRestoration } from "@/components/ScrollRestoration";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "Nora TrimTex",
  description: "Curtain trimmings, tassels, wall hooks, rosettes, fringes, piping, braids and cords for interior projects.",
  applicationName: "Nora TrimTex",
  manifest: "/manifest.webmanifest",
  category: "Curtain trimmings and accessories",
  openGraph: { type: "website", siteName: "Nora TrimTex", images: [{ url: "/brand/home/share.jpg?v=2", width: 1200, height: 630, alt: "Nora TrimTex curtain trimmings" }] },
  twitter: { card: "summary_large_image", images: ["/brand/home/share.jpg?v=2"] },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  // Keep the root layout request-independent. Next.js also uses it to render
  // /_not-found and /_global-error without a request workStore during builds.
  // Localized pages expose their language through Content-Language, hreflang
  // metadata and localized URLs; reading headers here makes builds unstable.
  return <html lang="en" data-scroll-behavior="smooth"><body><ScrollRestoration />{children}</body></html>;
}

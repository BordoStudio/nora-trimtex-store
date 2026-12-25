import type { Locale } from "@/lib/i18n";

export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://noratrim.com").replace(/\/$/, "");

export const languageAlternates = (path = "") => ({
  ru: `${siteUrl}/ru${path}`,
  uk: `${siteUrl}/uk${path}`,
  de: `${siteUrl}/de${path}`,
  en: `${siteUrl}/en${path}`,
  "x-default": `${siteUrl}/en${path}`,
});

export const htmlLanguage: Record<Locale, string> = { en: "en", de: "de", uk: "uk", ru: "ru" };

export const jsonLd = (value: unknown) => JSON.stringify(value).replace(/</g, "\\u003c");

/** A page that sets its own openGraph loses the root one, picture included, so each page spreads this in. */
export const shareCard = { type: "website" as const, siteName: "Nora TrimTex", images: [{ url: "/brand/home/share.jpg", width: 1200, height: 630, alt: "Nora TrimTex" }] };

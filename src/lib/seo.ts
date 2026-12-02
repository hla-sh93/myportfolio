import type { Metadata } from "next";
import { pageShareImage } from "@/lib/share";
import arMessages from "@/messages/ar.json";
import enMessages from "@/messages/en.json";

/**
 * The Open Graph fields that name the site and its language. Next replaces
 * `openGraph` per route rather than merging it, so a page that set its own
 * lost og:site_name and og:locale:alternate from the layout, and Facebook
 * read Arabic pages as en_US.
 */
export function openGraphLocale(locale: string) {
  const isAr = locale === "ar";
  return {
    siteName: (isAr ? arMessages : enMessages).metadata.siteName,
    locale: isAr ? "ar_SA" : "en_US",
    alternateLocale: isAr ? "en_US" : "ar_SA",
  };
}

/**
 * Truncates a string to a maximum length, appending an ellipsis if needed.
 *
 * @param text    - The string to truncate.
 * @param maxLen  - Maximum number of characters (default: 160).
 * @returns The truncated string.
 */
export function truncate(text: string, maxLen = 160): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trimEnd()}…`;
}

// ---------------------------------------------------------------------------
// Locale-prefixed page metadata
// ---------------------------------------------------------------------------

/**
 * Metadata for any locale-prefixed page other than the home page.
 *
 * The `[locale]` layout declares `alternates.canonical = /<locale>` for
 * itself, and Next merges parent metadata into every child page. A page that
 * only returns `{ title }` therefore inherits the home page's canonical,
 * hreflang, description and Open Graph — and tells search engines it is a
 * duplicate of the home page. Every page must declare its own; this is the
 * one place that knows how.
 */
export function localizedPageMetadata(options: {
  locale: string;
  /** Path without the locale, e.g. "/projects". */
  path: string;
  title: string;
  description: string;
  /** Which pre-built share card to use. */
  card: "home" | "projects" | "blog" | "about" | "contact";
  ogType?: "website" | "article";
}): Metadata {
  const { locale, path, title, description, card, ogType = "website" } = options;
  const clean = path.startsWith("/") ? path : `/${path}`;
  const metaDescription = truncate(description, 160);
  const url = `/${locale}${clean}`;

  return {
    title,
    description: metaDescription,
    alternates: {
      canonical: url,
      languages: {
        ar: `/ar${clean}`,
        en: `/en${clean}`,
        "x-default": `/ar${clean}`,
      },
    },
    openGraph: {
      ...openGraphLocale(locale),
      title,
      description: metaDescription,
      url,
      type: ogType,
      images: [pageShareImage(locale, card, title)],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: metaDescription,
      images: [pageShareImage(locale, card, title).url],
    },
  };
}

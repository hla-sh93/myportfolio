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
 * Shortens text for a meta description or a card, ending on a whole
 * sentence when one fits in at least half the room, else on a whole word
 * with an ellipsis. Cutting at a fixed length left all 55 project
 * descriptions stopping mid-word in search results.
 */
export function truncate(text: string, maxLen = 160): string {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (cleaned.length <= maxLen) return cleaned;
  const room = cleaned.slice(0, maxLen);
  const sentence = room.match(/^.*[.!?؟](?=\s|$)/)?.[0];
  if (sentence && sentence.length >= maxLen * 0.5) return sentence;
  const space = room.lastIndexOf(" ", maxLen - 1);
  const words = space > maxLen * 0.5 ? room.slice(0, space) : room.slice(0, maxLen - 1);
  return `${words.replace(/[\s,;:—–-]+$/, "")}…`;
}

/**
 * A page title for the layout's "%s | name" template, unless the result
 * would pass 70 characters; then the title stands alone. Fifteen article
 * titles were pushed over the length search results show by the suffix.
 */
export function fitTitle(title: string, locale: string): Metadata["title"] {
  const siteName = (locale === "ar" ? arMessages : enMessages).metadata.siteName;
  return `${title} | ${siteName}`.length > 70 ? { absolute: title } : title;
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
      // Next replaces alternates per page, so the feed link rides along.
      types: { "application/rss+xml": `/${locale}/rss.xml` },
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

/**
 * The site's public origin, without a trailing slash, for everything that
 * must be absolute: canonical and hreflang (metadataBase), the sitemap,
 * robots.txt, JSON-LD and the blur fetch.
 *
 * Five files each had their own copy with a localhost fallback, so a
 * deployment missing NEXT_PUBLIC_SITE_URL would have told search engines
 * that every page lives on http://localhost:3000. Order of preference:
 *
 * 1. NEXT_PUBLIC_SITE_URL, the one to set (custom domain included);
 * 2. on Vercel, the project's production domain, which Vercel provides to
 *    every build and function (previews included, so their canonicals point
 *    at production rather than at a throwaway preview URL);
 * 3. localhost, for `next dev` and local builds only, with a warning when a
 *    production build gets there.
 *
 * Server-side only: the VERCEL_* variables are not inlined into the client
 * bundle.
 */
function resolveSiteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");

  const vercelDomain = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercelDomain) return `https://${vercelDomain.replace(/\/+$/, "")}`;

  if (process.env.NODE_ENV === "production") {
    console.warn(
      "[site-url] NEXT_PUBLIC_SITE_URL is not set; canonical URLs, the sitemap and JSON-LD will point at http://localhost:3000"
    );
  }
  return "http://localhost:3000";
}

export const SITE_URL = resolveSiteUrl();

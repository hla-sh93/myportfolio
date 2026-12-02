import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site-url";

const BASE = SITE_URL;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        // /api/og is the share card for anything added since the last card
        // build; a crawler that honours robots.txt would otherwise show no
        // image at all for those pages. The longer rule wins the tie.
        allow: ["/", "/api/og"],
        disallow: ["/admin", "/api/"],
      },
    ],
    sitemap: `${BASE}/sitemap.xml`,
  };
}

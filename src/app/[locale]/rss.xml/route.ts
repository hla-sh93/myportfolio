import { getPublicArticles } from "@/lib/content";
import { blogCategoryLabel } from "@/lib/blog-categories";
import { routing } from "@/i18n/routing";
import { SITE_URL } from "@/lib/site-url";
import arMessages from "@/messages/ar.json";
import enMessages from "@/messages/en.json";

/**
 * /ar/rss.xml and /en/rss.xml: the latest articles for feed readers and
 * newsletter tools. Prerendered per locale and refreshed with the content
 * cache, like the pages.
 */
export const revalidate = 3600;

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

const xml = (s: string) =>
  s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);

export async function GET(_req: Request, { params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  if (!(routing.locales as readonly string[]).includes(raw)) return new Response(null, { status: 404 });
  const locale = raw as "ar" | "en";
  const isAr = locale === "ar";
  const m = isAr ? arMessages : enMessages;
  const articles = (await getPublicArticles()).slice(0, 20);
  const home = `${SITE_URL}/${locale}`;

  const items = articles
    .map((a) => {
      const url = `${home}/blog/${a.slug}`;
      return `    <item>
      <title>${xml(isAr ? a.titleAr : a.titleEn)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <pubDate>${a.publishedAt.toUTCString()}</pubDate>
      <description>${xml(isAr ? a.excerptAr : a.excerptEn)}</description>
${a.tags.map((t) => `      <category>${xml(blogCategoryLabel(t, locale))}</category>`).join("\n")}
    </item>`;
    })
    .join("\n");

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(`${m.blog.heading} | ${m.metadata.siteName}`)}</title>
    <link>${home}/blog</link>
    <atom:link href="${home}/rss.xml" rel="self" type="application/rss+xml"/>
    <description>${xml(m.blog.description)}</description>
    <language>${locale}</language>
${articles[0] ? `    <lastBuildDate>${articles[0].updatedAt.toUTCString()}</lastBuildDate>\n` : ""}${items}
  </channel>
</rss>
`;
  return new Response(body, {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
}

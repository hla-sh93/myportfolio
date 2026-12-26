import type { MetadataRoute } from "next";
import { getPublicProjects, getPublicArticles } from "@/lib/content";
import { SITE_URL } from "@/lib/site-url";

const BASE = SITE_URL;
const LOCALES = ["ar", "en"] as const;

/** One entry per (locale, path) with hreflang alternates — Arabic is the
 *  primary audience, so /ar is also the x-default. */
function entry(
  path: string,
  lastModified: Date | undefined,
  priority: number,
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"]
): MetadataRoute.Sitemap {
  return LOCALES.map((locale) => ({
    url: `${BASE}/${locale}${path}`,
    lastModified,
    priority,
    changeFrequency,
    alternates: {
      languages: {
        ar: `${BASE}/ar${path}`,
        en: `${BASE}/en${path}`,
        "x-default": `${BASE}/ar${path}`,
      },
    },
  }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const projects = await getPublicProjects();
  const articles = await getPublicArticles();

  /* Real dates, not the build time: a sitemap whose every entry changes on
     each deploy teaches search engines to ignore lastmod. A listing changes
     when its newest item does; about and contact carry none rather than a
     made-up one. */
  const latest = (dates: Date[]) =>
    dates.length ? new Date(Math.max(...dates.map((d) => +d))) : undefined;
  const projectsChanged = latest(projects.map((p) => p.updatedAt));
  const articlesChanged = latest(articles.map((a) => a.updatedAt));
  const anythingChanged = latest([projectsChanged, articlesChanged].filter((d): d is Date => !!d));

  return [
    ...entry("", anythingChanged, 1, "weekly"),
    ...entry("/projects", projectsChanged, 0.9, "weekly"),
    ...entry("/about", undefined, 0.8, "monthly"),
    ...entry("/blog", articlesChanged, 0.8, "weekly"),
    ...entry("/contact", undefined, 0.7, "yearly"),
    ...entry("/privacy", undefined, 0.2, "yearly"),
    ...projects.flatMap((p) => entry(`/projects/detail/${p.slug}`, p.updatedAt, 0.8, "monthly")),
    ...articles.flatMap((a) => entry(`/blog/${a.slug}`, a.updatedAt, 0.7, "monthly")),
  ];
}

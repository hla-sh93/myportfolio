/**
 * Public read layer over the content store — revives dates and fills the
 * runtime fields (likeCount/views) so components keep the same shapes they
 * had with the static content files.
 */
import "server-only";
import type { ArticleCardData, ProjectCardData } from "@/types";
import {
  getStoredArticles,
  getStoredCertificates,
  getStoredExperiences,
  getStoredProjects,
  getStoredStats,
  type StoredArticle,
  type StoredProject,
  getStoredProjectBySlug,
} from "@/lib/content-store";
import { siteDay } from "@/lib/format";
import readingTime from "reading-time";

function reviveProject(p: StoredProject) {
  return {
    ...p,
    // 28 of 34 projects have no `year` stored, so the facts row on their case
    // study showed a gap. The year was never actually missing — `publishedAt`
    // carries it, and for all six projects that set both, the two agree
    // exactly. Falling back here rather than copying the value into `year`
    // keeps one source of truth: change the date and the year follows.
    // On the site's calendar, not UTC: projects are stamped at Damascus
    // midnight, which is 21:00Z the evening before — living-app-ui said 2023.
    year: p.year ?? siteDay(p.publishedAt).getFullYear(),
    likeCount: 0,
    publishedAt: new Date(p.publishedAt),
    createdAt: new Date(p.publishedAt),
    updatedAt: new Date(p.updatedAt ?? p.publishedAt),
    media: p.media.map((m) => ({
      ...m,
      projectId: p.id,
      createdAt: new Date(p.publishedAt),
    })),
    likes: [] as never[],
  };
}

/**
 * Minutes to read a body, counted from the body. The stored readTime was
 * typed by hand in the admin and said 8–10 minutes on sixteen articles of
 * 400–500 words; it is no longer shown.
 */
export function readMinutes(body: string): number {
  return Math.max(1, Math.round(readingTime(body ?? "").minutes));
}

function reviveArticle(a: StoredArticle) {
  return {
    ...a,
    readTimeEn: readMinutes(a.bodyEn),
    readTimeAr: readMinutes(a.bodyAr),
    views: 0,
    publishedAt: new Date(a.publishedAt),
    createdAt: new Date(a.publishedAt),
    updatedAt: new Date(a.updatedAt ?? a.publishedAt),
  };
}

export type PublicProject = ReturnType<typeof reviveProject>;
export type PublicArticle = ReturnType<typeof reviveArticle>;

type Counter = { views?: number; likes?: number } | undefined;

/** The slice of a project a card renders; see ProjectCardData for why. */
export function projectCard(p: PublicProject, counter?: Counter): ProjectCardData {
  return {
    id: p.id,
    slug: p.slug,
    titleEn: p.titleEn,
    titleAr: p.titleAr,
    descEn: p.descEn,
    descAr: p.descAr,
    category: p.category,
    coverImage: p.coverImage,
    blurDataUrl: p.blurDataUrl,
    tools: p.tools,
    role: p.role,
    year: p.year,
    featured: p.featured,
    likeCount: counter?.likes ?? 0,
    publishedAt: p.publishedAt.toISOString(),
  };
}

export function articleCard(a: PublicArticle): ArticleCardData {
  return {
    id: a.id,
    slug: a.slug,
    titleEn: a.titleEn,
    titleAr: a.titleAr,
    excerptEn: a.excerptEn,
    excerptAr: a.excerptAr,
    coverImage: a.coverImage,
    tags: a.tags,
    readTime: a.readTime,
    readTimeEn: a.readTimeEn,
    readTimeAr: a.readTimeAr,
    publishedAt: a.publishedAt,
  };
}

export async function getPublicProjects(): Promise<PublicProject[]> {
  const all = await getStoredProjects();
  return all.filter((p) => p.published).map(reviveProject);
}

/**
 * Five, not four: the home grid gives the first project the full row and
 * fills two columns with the rest, so a fourth leaves the last cell empty.
 * Feature fewer than five and the row simply ends early.
 */
export const FEATURED_ON_HOME = 5;

export async function getFeaturedProjects(): Promise<PublicProject[]> {
  const all = await getPublicProjects();
  return all.filter((p) => p.featured).slice(0, FEATURED_ON_HOME);
}

export async function getPublicProject(
  slug: string
): Promise<PublicProject | null> {
  const p = await getStoredProjectBySlug(slug);
  return p && p.published ? reviveProject(p) : null;
}

/**
 * A post dated in the future is scheduled, not published. It stays out of the
 * listings and off its own URL until the day it is due.
 */
const isLive = (a: PublicArticle) => +a.publishedAt <= Date.now();

export async function getPublicArticles(): Promise<PublicArticle[]> {
  const all = await getStoredArticles();
  return all
    .filter((a) => a.published)
    .map(reviveArticle)
    .filter(isLive)
    .sort((a, b) => +b.publishedAt - +a.publishedAt);
}

export async function getPublicArticle(
  slug: string
): Promise<PublicArticle | null> {
  const all = await getStoredArticles();
  const a = all.find((x) => x.slug === slug && x.published);
  if (!a) return null;
  const article = reviveArticle(a);
  return isLive(article) ? article : null;
}

export async function getExperiences(locale: string) {
  const ar = locale === "ar";
  const all = await getStoredExperiences();
  return all.map((e) => ({
    role: ar ? e.roleAr : e.roleEn,
    company: ar ? e.companyAr : e.companyEn,
    period: ar ? e.periodAr : e.periodEn,
    desc: ar ? e.descAr : e.descEn,
  }));
}

/* ── Key highlights ───────────────────────────────────────────────────────
   Every number on the home page is counted from the content itself, so it
   can't drift out of date the way a hand-typed figure does: publish a
   project and the count moves with it. A stat with no `source` keeps the
   literal value stored for it. */

const MONTH_INDEX: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};

/** "Aug 2016 – Jan 2019" → the start date. */
function parsePeriodStart(period: string): Date | null {
  const m = /^\s*([A-Za-z]{3})[a-z]*\.?\s+(\d{4})/.exec(period);
  if (!m) return null;
  const month = MONTH_INDEX[m[1].toLowerCase()];
  if (month === undefined) return null;
  return new Date(Date.UTC(Number(m[2]), month, 1));
}

/** The same client written in both languages must not be counted twice. */
const CLIENT_ALIASES: Record<string, string> = {
  "أخضر": "akhdar",
  "نعناع": "nana",
  "bw group": "bw",
};

function clientKey(raw: string) {
  const trimmed = raw.trim();
  return CLIENT_ALIASES[trimmed] ?? CLIENT_ALIASES[trimmed.toLowerCase()] ?? trimmed.toLowerCase();
}

async function countHighlight(source: string): Promise<number | null> {
  switch (source) {
    case "years": {
      const starts = (await getStoredExperiences())
        .map((e) => parsePeriodStart(e.periodEn))
        .filter((d): d is Date => d !== null);
      if (!starts.length) return null;

      const first = new Date(Math.min(...starts.map((d) => d.getTime())));
      const now = new Date();
      const years = now.getUTCFullYear() - first.getUTCFullYear();
      // a year only counts once it has actually finished
      const reached =
        now.getUTCMonth() > first.getUTCMonth() ||
        (now.getUTCMonth() === first.getUTCMonth() &&
          now.getUTCDate() >= first.getUTCDate());
      return Math.max(0, reached ? years : years - 1);
    }
    case "projects":
      return (await getPublicProjects()).length;
    case "clients": {
      const clients = (await getPublicProjects())
        .map((p) => clientKey(p.client ?? ""))
        .filter(Boolean);
      return new Set(clients).size;
    }
    case "certificates":
      return (await getCertificates()).length;
    default:
      return null;
  }
}

/** The stored highlights, with every counted one showing its current count. */
export async function getCountedStats() {
  const all = await getStoredStats();
  return Promise.all(
    all.map(async (s) => ({
      ...s,
      value: (s.source ? await countHighlight(s.source) : null) ?? s.value,
    }))
  );
}

export async function getHighlights(locale: string) {
  return (await getCountedStats()).map((s) => ({
    value: s.value,
    suffix: s.suffix,
    label: locale === "ar" ? s.labelAr : s.labelEn,
  }));
}

export async function getCertificates() {
  return getStoredCertificates();
}

/**
 * Up to `count` other pieces to read next: most shared tags first, then the
 * same group (a project's category), then the newest. Every article used to
 * end at prev/next in publication order, with no link to anything related.
 */
export function relatedItems<T extends { slug: string; tags: string[]; publishedAt: Date }>(
  item: T,
  pool: T[],
  count = 3,
  sameGroup: (other: T) => boolean = () => false
): T[] {
  const tags = new Set(item.tags);
  return pool
    .filter((other) => other.slug !== item.slug)
    .map((other) => ({
      other,
      score: other.tags.filter((t) => tags.has(t)).length * 2 + (sameGroup(other) ? 1 : 0),
    }))
    .sort((a, b) => b.score - a.score || +b.other.publishedAt - +a.other.publishedAt)
    .slice(0, count)
    .map((r) => r.other);
}

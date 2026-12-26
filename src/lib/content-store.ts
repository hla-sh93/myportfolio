/**
 * Content store — Postgres when DATABASE_URL is reachable, JSON files under
 * data/ otherwise. Same contract either way, so callers never branch.
 *
 * Why both: Vercel's filesystem is ephemeral, so the database is the only
 * durable store in production. Locally (and on a fresh clone with no DB) the
 * JSON files keep the site fully working, and they double as the seed that
 * scripts/migrate-to-db.mjs imports.
 *
 * Every function is async — the database path cannot be synchronous.
 */
import "server-only";
import { unstable_cache } from "next/cache";
import { cache } from "react";
import fs from "node:fs";
import path from "node:path";
import { db } from "@/lib/db";
import type {
  Article as ArticleRow,
  Certificate as CertificateRow,
  ContactMessage as MessageRow,
  Media as MediaRow,
  Project as ProjectRow,
} from "@prisma/client";
import { projects as staticProjects } from "@/content/projects";
import { normaliseLinks as toLinks, type ProjectLink } from "@/lib/link-types";
import staticCertificates from "@/content/certificates.json";
import arMessages from "@/messages/ar.json";
import enMessages from "@/messages/en.json";

const DATA_DIR = path.join(process.cwd(), "data");

/* ── types ────────────────────────────────────────────────────────────── */

export type MediaItem = {
  id: string;
  url: string;
  type: "IMAGE" | "VIDEO";
  altEn: string;
  altAr: string;
  order: number;
  width: number;
  height: number;
};

export { LINK_TYPES, normaliseLinks } from "@/lib/link-types";
export type { LinkType, ProjectLink } from "@/lib/link-types";

export type StoredProject = {
  id: string;
  slug: string;
  titleEn: string;
  titleAr: string;
  descEn: string;
  descAr: string;
  bodyEn: string | null;
  bodyAr: string | null;
  category: "UIUX" | "WEBSITES" | "GRAPHIC_DESIGN" | "VIDEOS";
  tags: string[];
  coverImage: string;
  blurDataUrl: string | null;
  client: string | null;
  role: string | null;
  tools: string[];
  year: number | null;
  /** Superseded by `links`; read only when a row predates the change. */
  liveUrl: string | null;
  /** Where the work can be visited. A project can have more than one. */
  links: ProjectLink[];
  featured: boolean;
  published: boolean;
  publishedAt: string; // ISO
  /** Last edit (ISO). The database stamps it; older JSON rows lack it. */
  updatedAt?: string;
  media: MediaItem[];
};

export type StoredArticle = {
  id: string;
  slug: string;
  titleEn: string;
  titleAr: string;
  excerptEn: string;
  excerptAr: string;
  bodyEn: string;
  bodyAr: string;
  coverImage: string;
  tags: string[];
  readTime: number;
  published: boolean;
  publishedAt: string; // ISO
  /** Last edit (ISO). The database stamps it; older JSON rows lack it. */
  updatedAt?: string;
};

export type StoredExperience = {
  id: string;
  roleEn: string;
  roleAr: string;
  companyEn: string;
  companyAr: string;
  periodEn: string;
  periodAr: string;
  descEn: string;
  descAr: string;
  order: number;
};

export type StoredStat = {
  id: string;
  value: number;
  suffix: string;
  labelEn: string;
  labelAr: string;
  /**
   * Counts this stat from the content instead of trusting `value`:
   * "years" (from the experience timeline) | "projects" | "clients" |
   * "certificates". Leave it off to publish a literal number.
   */
  source?: "years" | "projects" | "clients" | "certificates";
};

export type StoredCertificate = {
  id: string;
  title: string;
  issuer: string | null;
  date: string | null;
  category: string;
  url: string;
  width: number;
  height: number;
  blurDataUrl: string | null;
  order: number;
};

export type StoredMessage = {
  id: string;
  name: string;
  email: string;
  subject: string;
  message: string;
  read: boolean;
  createdAt: string; // ISO
};

/* ── low-level file helpers ───────────────────────────────────────────── */

function file(name: string) {
  return path.join(DATA_DIR, `${name}.json`);
}

function readFileCollection<T>(name: string, seed: () => T[]): T[] {
  try {
    return JSON.parse(fs.readFileSync(file(name), "utf8")) as T[];
  } catch {
    const seeded = seed();
    writeFileCollection(name, seeded);
    return seeded;
  }
}

/** False when the write did not happen: a read-only filesystem (serverless). */
function writeFileCollection<T>(name: string, data: T[]): boolean {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(file(name), JSON.stringify(data, null, 1));
    return true;
  } catch {
    return false;
  }
}

export function newId(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

const iso = (d: Date | null | undefined) => (d ?? new Date()).toISOString();

const dbConfigured = () => Boolean(process.env.DATABASE_URL);

/**
 * Called from the catch of every write. When a database IS configured, a
 * failure is a real fault and must surface — silently writing to the local
 * filesystem instead would look like success while losing the data on
 * Vercel, where that filesystem is thrown away.
 */
function writeFailed(op: string, error: unknown): void {
  if (dbConfigured()) {
    console.error(`[content-store] ${op} failed`, error);
    throw error;
  }
}

/**
 * Called from the catch of every read. Without a database the file store is
 * the source and the error is expected. With one, in production, a failed
 * read used to serve the git-tracked JSON copy instead, silently and cached
 * for an hour: stale or deleted content came back with nothing in the logs.
 * Now it is logged and thrown. Next keeps serving the last page it rendered
 * successfully, and the next revalidation tries the database again.
 * Development keeps the fallback, so a laptop without database access works.
 */
function readFailed(what: string, error: unknown): void {
  if (dbConfigured() && process.env.NODE_ENV === "production") {
    console.error(`[content-store] reading ${what} failed`, error);
    throw error;
  }
}

/* ── seeds ────────────────────────────────────────────────────────────── */

function seedProjects(): StoredProject[] {
  return staticProjects.map((p) => ({
    id: p.id,
    slug: p.slug,
    titleEn: p.titleEn,
    titleAr: p.titleAr,
    descEn: p.descEn,
    descAr: p.descAr,
    bodyEn: p.bodyEn ?? null,
    bodyAr: p.bodyAr ?? null,
    category: p.category,
    tags: p.tags,
    coverImage: p.coverImage,
    blurDataUrl: p.blurDataUrl ?? null,
    client: p.client ?? null,
    role: p.role ?? null,
    tools: p.tools,
    year: p.year ?? null,
    liveUrl: null,
    links: toLinks((p as { links?: unknown }).links),
    featured: p.featured,
    published: p.published,
    publishedAt: new Date(p.publishedAt).toISOString(),
    media: p.media.map((m) => ({
      id: m.id,
      url: m.url,
      type: m.type,
      altEn: m.altEn,
      altAr: m.altAr,
      order: m.order,
      width: m.width,
      height: m.height,
    })),
  }));
}

type ExpMsg = { role: string; company: string; period: string; desc: string };

function seedExperiences(): StoredExperience[] {
  const ar = arMessages.about.experience as unknown as Record<string, ExpMsg>;
  const en = enMessages.about.experience as unknown as Record<string, ExpMsg>;
  const keys = Object.keys(ar).filter((k) => /^e\d+$/.test(k));
  return keys.map((k, i) => {
    const a = ar[k] as ExpMsg;
    const e = en[k] as ExpMsg;
    return {
      id: k,
      roleEn: e.role,
      roleAr: a.role,
      companyEn: e.company,
      companyAr: a.company,
      periodEn: e.period,
      periodAr: a.period,
      descEn: e.desc,
      descAr: a.desc,
      order: i,
    };
  });
}

function seedStats(): StoredStat[] {
  const ar = arMessages.home.stats;
  const en = enMessages.home.stats;
  // Real numbers from the CV (Zanqa Education Platform + career span)
  return [
    { id: "years", value: 7, suffix: "+", labelEn: en.yearsExperience, labelAr: ar.yearsExperience },
    { id: "users", value: 94, suffix: "K+", labelEn: en.usersReached, labelAr: ar.usersReached },
    { id: "downloads", value: 50, suffix: "K+", labelEn: en.appDownloads, labelAr: ar.appDownloads },
    { id: "publishers", value: 3, suffix: "K+", labelEn: en.publishersServed, labelAr: ar.publishersServed },
  ];
}

type SeedCertificate = {
  url: string;
  title: string;
  issuer?: string | null;
  date?: string | null;
  category?: string;
  width?: number;
  height?: number;
  blurDataUrl?: string | null;
};

function seedCertificates(): StoredCertificate[] {
  return (staticCertificates as SeedCertificate[]).map((c, i) => ({
    id: `cert-${path.basename(c.url).replace(/\.[a-z0-9]+$/i, "")}`,
    title: c.title,
    issuer: c.issuer ?? null,
    date: c.date ?? null,
    category: c.category ?? "uiux",
    url: c.url,
    width: c.width ?? 1200,
    height: c.height ?? 900,
    blurDataUrl: c.blurDataUrl ?? null,
    order: i,
  }));
}

function seedArticles(): StoredArticle[] {
  return [];
}

/* ── row mappers (Prisma → Stored) ────────────────────────────────────── */

const toProject = (p: ProjectRow & { media?: MediaRow[] }): StoredProject => ({
  id: p.id,
  slug: p.slug,
  titleEn: p.titleEn,
  titleAr: p.titleAr,
  descEn: p.descEn,
  descAr: p.descAr,
  bodyEn: p.bodyEn,
  bodyAr: p.bodyAr,
  category: p.category,
  tags: p.tags ?? [],
  coverImage: p.coverImage,
  blurDataUrl: p.blurDataUrl,
  client: p.client,
  role: p.role,
  tools: p.tools ?? [],
  year: p.year,
  liveUrl: p.liveUrl ?? null,
  links: toLinks(p.links, p.liveUrl),
  featured: p.featured,
  published: p.published,
  publishedAt: iso(p.publishedAt),
  updatedAt: iso(p.updatedAt),
  media: (p.media ?? [])
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((m) => ({
      id: m.id,
      url: m.url,
      type: m.type,
      altEn: m.altEn ?? "",
      altAr: m.altAr ?? "",
      order: m.order,
      width: m.width ?? 1600,
      height: m.height ?? 1200,
    })),
});

const toArticle = (a: ArticleRow): StoredArticle => ({
  id: a.id,
  slug: a.slug,
  titleEn: a.titleEn,
  titleAr: a.titleAr,
  excerptEn: a.excerptEn ?? "",
  excerptAr: a.excerptAr ?? "",
  bodyEn: a.bodyEn,
  bodyAr: a.bodyAr,
  coverImage: a.coverImage ?? "/images/placeholder.jpg",
  tags: a.tags ?? [],
  readTime: a.readTime ?? 5,
  published: a.published,
  publishedAt: iso(a.publishedAt),
  updatedAt: iso(a.updatedAt),
});

const toCertificate = (c: CertificateRow): StoredCertificate => ({
  id: c.id,
  title: c.title,
  issuer: c.issuer,
  date: c.date,
  category: c.category,
  url: c.url,
  width: c.width,
  height: c.height,
  blurDataUrl: c.blurDataUrl,
  order: c.order,
});

const toMessage = (m: MessageRow): StoredMessage => ({
  id: m.id,
  name: m.name,
  email: m.email,
  subject: m.subject,
  message: m.message,
  read: m.read,
  createdAt: iso(m.createdAt),
});

/* ── text corrections ───────────────────────────────────────────────── */

export type TextCorrection = {
  file: "projects" | "articles" | "experiences";
  id: string;
  field: string;
  from: string;
  to: string;
};
export type CorrectionOutcome = "applied" | "already" | "changed" | "missing";

/** Only copy fields can be corrected this way, never slugs, ids or flags. */
const CORRECTABLE: Record<TextCorrection["file"], readonly string[]> = {
  projects: ["titleAr", "descAr", "bodyAr", "titleEn", "descEn", "bodyEn"],
  articles: ["titleAr", "excerptAr", "bodyAr", "titleEn", "excerptEn", "bodyEn"],
  experiences: ["descAr", "descEn"],
};

/**
 * Applies one wording fix to the stored entry, and only if the original
 * sentence is still there exactly once. A field edited in the panel since
 * (the sentence is gone) is reported as "changed" and left alone, so a
 * correction can never undo the owner's own edit. Running it twice is safe:
 * the second time it finds the new wording and reports "already".
 */
/** Whether two passages share a run of at least 20 characters. */
function overlaps(a: string, b: string): boolean {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.length < 20) return long.includes(short);
  for (let i = 0; i + 20 <= short.length; i += 5) if (long.includes(short.slice(i, i + 20))) return true;
  return false;
}

/**
 * `later` is the rest of the list. When a later fix to the same field has
 * rewritten this sentence again, neither this fix's original nor its wording
 * is left; that is "already", not an edit made in the panel.
 */
export async function applyTextCorrection(
  c: TextCorrection,
  later: TextCorrection[] = []
): Promise<CorrectionOutcome> {
  if (!CORRECTABLE[c.file]?.includes(c.field)) return "missing";
  const decide = (current: unknown): { next: string } | CorrectionOutcome => {
    if (typeof current !== "string") return "missing";
    // "Already" is checked first: a fix can contain its own original
    // ("لا يستحق" -> "لا يستحق العناء"), and a second run would apply it again.
    if (current.includes(c.to)) return "already";
    const hits = current.split(c.from).length - 1;
    if (
      hits === 0 &&
      later.some((l) => l.file === c.file && l.id === c.id && l.field === c.field && current.includes(l.to) && overlaps(c.to, l.from))
    ) {
      return "already";
    }
    if (hits === 1) return { next: current.replace(c.from, () => c.to) };
    return "changed";
  };

  if (dbConfigured()) {
    const model = { projects: db.project, articles: db.article, experiences: db.experience }[c.file] as unknown as {
      findUnique(a: { where: { id: string } }): Promise<Record<string, unknown> | null>;
      update(a: { where: { id: string }; data: Record<string, string> }): Promise<unknown>;
    };
    const row = await model.findUnique({ where: { id: c.id } });
    if (!row) return "missing";
    const d = decide(row[c.field]);
    if (typeof d === "string") return d;
    await model.update({ where: { id: c.id }, data: { [c.field]: d.next } });
    return "applied";
  }

  const seeds = { projects: seedProjects, articles: seedArticles, experiences: seedExperiences } as const;
  const all = readFileCollection<Record<string, unknown>>(c.file, seeds[c.file] as () => Record<string, unknown>[]);
  const item = all.find((x) => x.id === c.id);
  if (!item) return "missing";
  const d = decide(item[c.field]);
  if (typeof d === "string") return d;
  item[c.field] = d.next;
  writeFileCollection(c.file, all);
  return "applied";
}

/**
 * What the database already holds, by id and slug, straight from the
 * database: no cache and no file fallback, so the repo import can tell new
 * entries from existing ones. Throws when no database is configured, since
 * there is then nothing to import into.
 */
export async function listDatabaseKeys(): Promise<{
  projects: { id: string; slug: string }[];
  articles: { id: string; slug: string }[];
}> {
  if (!dbConfigured()) throw new Error("No database is configured (DATABASE_URL is empty)");
  const select = { id: true, slug: true } as const;
  const [projects, articles] = await Promise.all([
    db.project.findMany({ select }),
    db.article.findMany({ select }),
  ]);
  return { projects, articles };
}

/* ── projects ─────────────────────────────────────────────────────────── */

async function readStoredProjects(): Promise<StoredProject[]> {
  try {
    const rows = await db.project.findMany({
      include: { media: true },
      orderBy: { publishedAt: "desc" },
    });
    if (rows.length > 0) return rows.map(toProject);
  } catch (e) {
    readFailed("projects", e);
  }
  return readFileCollection<StoredProject>("projects", seedProjects).map(withLinks);
}

async function readStoredProject(
  idOrSlug: string
): Promise<StoredProject | null> {
  try {
    const row = await db.project.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
      include: { media: true },
    });
    if (row) return toProject(row);
  } catch (e) {
    readFailed("project", e);
  }
  const all = readFileCollection<StoredProject>("projects", seedProjects);
  const found = all.find((p) => p.id === idOrSlug || p.slug === idOrSlug);
  return found ? withLinks(found) : null;
}

/**
 * The public lookup: by slug only, and a database that answers "no such
 * row" is believed. readStoredProject above is the admin's id-or-slug
 * lookup; used publicly it gave every project a second URL under its id,
 * and when a project was deleted or renamed the file copy kept answering
 * at the old address with published: true.
 */
async function readStoredProjectBySlug(slug: string): Promise<StoredProject | null> {
  if (dbConfigured()) {
    try {
      const row = await db.project.findUnique({ where: { slug }, include: { media: true } });
      if (row) return toProject(row);
      // An empty table is a database not yet seeded; the files stand in,
      // as they do for the listings.
      if ((await db.project.count()) > 0) return null;
    } catch (e) {
      readFailed("project by slug", e);
    }
  }
  const found = readFileCollection<StoredProject>("projects", seedProjects).find(
    (p) => p.slug === slug
  );
  return found ? withLinks(found) : null;
}

/**
 * A record written before `links` existed — in the JSON file, or sitting in a
 * cache from an earlier deployment — has no such field, and the page maps over
 * it. Filling it on read costs nothing and removes a whole class of crash.
 */
function withLinks(p: StoredProject): StoredProject {
  return p.links ? p : { ...p, links: toLinks(undefined, p.liveUrl) };
}

/**
 * `keepOtherMedia` leaves gallery items that are not in `media` alone. The
 * edit form sends the whole gallery, so it removes what was dropped; the
 * repo import sends only the repo's pictures and must not delete the ones
 * added in the panel.
 */
export async function upsertProject(
  project: StoredProject,
  { keepOtherMedia = false }: { keepOtherMedia?: boolean } = {}
) {
  const { media, ...rest } = project;
  const row = {
    slug: rest.slug,
    titleEn: rest.titleEn,
    titleAr: rest.titleAr,
    descEn: rest.descEn,
    descAr: rest.descAr,
    bodyEn: rest.bodyEn,
    bodyAr: rest.bodyAr,
    category: rest.category,
    tags: rest.tags,
    coverImage: rest.coverImage,
    blurDataUrl: rest.blurDataUrl,
    client: rest.client,
    role: rest.role,
    tools: rest.tools,
    year: rest.year,
    // the old column is kept truthful for anything still reading it
    liveUrl: rest.links.find((l) => l.type === "site")?.url ?? rest.liveUrl ?? null,
    links: rest.links,
    featured: rest.featured,
    published: rest.published,
    publishedAt: new Date(rest.publishedAt),
  };
  try {
    await db.project.upsert({
      where: { id: project.id },
      create: { id: project.id, ...row },
      update: row,
    });
    /* Order and membership both come from the form, but write the new
       gallery before removing the old one. Deleting first meant a failed
       insert left the project with no pictures and nothing to roll back to,
       because the HTTP driver has no transaction to undo it with. */
    for (const m of media) {
      const row = { ...m, projectId: project.id };
      await db.media.upsert({ where: { id: m.id }, create: row, update: row });
    }
    const keep = media.map((m) => m.id);
    if (!keepOtherMedia) await db.media.deleteMany({
      where: { projectId: project.id, id: { notIn: keep.length ? keep : ["-"] } },
    });
    return;
  } catch (e) {
    writeFailed("write", e);
  }
  const all = readFileCollection<StoredProject>("projects", seedProjects);
  const i = all.findIndex((p) => p.id === project.id);
  if (i >= 0) all[i] = project;
  else all.unshift(project);
  writeFileCollection("projects", all);
}

/**
 * Flips one flag, from the value stored now. Going through upsertProject
 * wrote the whole project back from an hour-old cached copy, which could undo
 * a newer edit for the sake of a checkbox. False when there is no such row.
 */
export async function toggleProjectFlag(
  id: string,
  key: "published" | "featured"
): Promise<boolean> {
  try {
    const row = await db.project.findUnique({ where: { id }, select: { published: true, featured: true } });
    if (row) {
      await db.project.update({ where: { id }, data: { [key]: !row[key] } });
      return true;
    }
    if (dbConfigured()) return false;
  } catch (e) {
    writeFailed("toggle", e);
  }
  const all = readFileCollection<StoredProject>("projects", seedProjects);
  const p = all.find((x) => x.id === id);
  if (!p) return false;
  p[key] = !p[key];
  return writeFileCollection("projects", all);
}

/** Whether another entry already has this address, asked of the store itself. */
export async function isSlugTaken(kind: "project" | "article", slug: string, exceptId: string): Promise<boolean> {
  const where = { slug, id: { not: exceptId } };
  try {
    const n = kind === "project" ? await db.project.count({ where }) : await db.article.count({ where });
    if (n > 0 || dbConfigured()) return n > 0;
  } catch (e) {
    readFailed("slug", e);
  }
  const all: { id: string; slug: string }[] =
    kind === "project"
      ? readFileCollection<StoredProject>("projects", seedProjects)
      : readFileCollection<StoredArticle>("articles", seedArticles);
  return all.some((x) => x.slug === slug && x.id !== exceptId);
}

export async function deleteProject(id: string) {
  try {
    await db.project.delete({ where: { id } });
    return;
  } catch (e) {
    writeFailed("write", e);
  }
  const all = readFileCollection<StoredProject>("projects", seedProjects);
  writeFileCollection(
    "projects",
    all.filter((p) => p.id !== id)
  );
}

/* ── articles ─────────────────────────────────────────────────────────── */

async function readStoredArticles(): Promise<StoredArticle[]> {
  try {
    const rows = await db.article.findMany({ orderBy: { publishedAt: "desc" } });
    if (rows.length > 0) return rows.map(toArticle);
  } catch (e) {
    readFailed("articles", e);
  }
  return readFileCollection<StoredArticle>("articles", seedArticles);
}

async function readStoredArticle(
  idOrSlug: string
): Promise<StoredArticle | null> {
  try {
    const row = await db.article.findFirst({
      where: { OR: [{ id: idOrSlug }, { slug: idOrSlug }] },
    });
    if (row) return toArticle(row);
  } catch (e) {
    readFailed("article", e);
  }
  const all = readFileCollection<StoredArticle>("articles", seedArticles);
  return all.find((a) => a.id === idOrSlug || a.slug === idOrSlug) ?? null;
}

export async function upsertArticle(article: StoredArticle) {
  // updatedAt is the database's to stamp (@updatedAt); the file store keeps
  // the value the action set.
  const { id, publishedAt, updatedAt, ...rest } = article;
  void updatedAt;
  const row = { ...rest, publishedAt: new Date(publishedAt) };
  try {
    await db.article.upsert({
      where: { id },
      create: { id, ...row },
      update: row,
    });
    return;
  } catch (e) {
    writeFailed("write", e);
  }
  const all = readFileCollection<StoredArticle>("articles", seedArticles);
  const i = all.findIndex((a) => a.id === id);
  if (i >= 0) all[i] = article;
  else all.unshift(article);
  writeFileCollection("articles", all);
}

export async function deleteArticle(id: string) {
  try {
    await db.article.delete({ where: { id } });
    return;
  } catch (e) {
    writeFailed("write", e);
  }
  const all = readFileCollection<StoredArticle>("articles", seedArticles);
  writeFileCollection(
    "articles",
    all.filter((a) => a.id !== id)
  );
}

/* ── experiences ──────────────────────────────────────────────────────── */

async function readStoredExperiences(): Promise<StoredExperience[]> {
  try {
    const rows = await db.experience.findMany({ orderBy: { order: "asc" } });
    if (rows.length > 0) {
      return rows.map((e) => ({
        id: e.id,
        roleEn: e.roleEn,
        roleAr: e.roleAr,
        companyEn: e.companyEn,
        companyAr: e.companyAr,
        periodEn: e.periodEn,
        periodAr: e.periodAr,
        descEn: e.descEn,
        descAr: e.descAr,
        order: e.order,
      }));
    }
  } catch (e) {
    readFailed("experiences", e);
  }
  return readFileCollection<StoredExperience>("experiences", seedExperiences).sort(
    (a, b) => a.order - b.order
  );
}

export async function upsertExperience(exp: StoredExperience) {
  const { id, ...row } = exp;
  try {
    await db.experience.upsert({
      where: { id },
      create: { id, ...row },
      update: row,
    });
    return;
  } catch (e) {
    writeFailed("write", e);
  }
  const all = readFileCollection<StoredExperience>("experiences", seedExperiences);
  const i = all.findIndex((e) => e.id === id);
  if (i >= 0) all[i] = exp;
  else all.push(exp);
  writeFileCollection("experiences", all);
}

export async function deleteExperience(id: string) {
  try {
    await db.experience.delete({ where: { id } });
    return;
  } catch (e) {
    writeFailed("write", e);
  }
  const all = readFileCollection<StoredExperience>("experiences", seedExperiences);
  writeFileCollection(
    "experiences",
    all.filter((e) => e.id !== id)
  );
}

/* ── stats (key highlights) ───────────────────────────────────────────── */

async function readStoredStats(): Promise<StoredStat[]> {
  try {
    const rows = await db.highlight.findMany({ orderBy: { order: "asc" } });
    if (rows.length > 0) {
      return rows.map((s) => ({
        id: s.id,
        value: s.value,
        suffix: s.suffix,
        labelEn: s.labelEn,
        labelAr: s.labelAr,
        // Without this the database path silently drops `source`, and every
        // stat falls back to its stored literal — the counting never runs.
        source: (s.source ?? undefined) as StoredStat["source"],
      }));
    }
  } catch (e) {
    readFailed("stats", e);
  }
  return readFileCollection<StoredStat>("stats", seedStats);
}

export async function saveStats(stats: StoredStat[]) {
  try {
    // Sequential rather than $transaction: the Neon HTTP driver has no
    // transaction support, and a batch here would fail as a whole. Rows are
    // removed last, so a write that fails half way loses nothing.
    for (const [i, s] of stats.entries()) {
      const row = {
        value: s.value,
        suffix: s.suffix,
        labelEn: s.labelEn,
        labelAr: s.labelAr,
        source: s.source ?? null,
        order: i,
      };
      await db.highlight.upsert({
        where: { id: s.id },
        create: { id: s.id, ...row },
        update: row,
      });
    }
    await db.highlight.deleteMany({ where: { id: { notIn: stats.map((s) => s.id) } } });
    return;
  } catch (e) {
    writeFailed("saveStats", e);
  }
  writeFileCollection("stats", stats);
}

/* ── certificates ─────────────────────────────────────────────────────── */

async function readStoredCertificates(): Promise<StoredCertificate[]> {
  try {
    const rows = await db.certificate.findMany({ orderBy: { order: "asc" } });
    if (rows.length > 0) return rows.map(toCertificate);
  } catch (e) {
    readFailed("certificates", e);
  }
  return readFileCollection<StoredCertificate>("certificates", seedCertificates);
}

export async function upsertCertificate(cert: StoredCertificate) {
  const { id, ...row } = cert;
  try {
    await db.certificate.upsert({
      where: { id },
      create: { id, ...row },
      update: row,
    });
    return;
  } catch (e) {
    writeFailed("write", e);
  }
  const all = readFileCollection<StoredCertificate>("certificates", seedCertificates);
  const i = all.findIndex((c) => c.id === id);
  if (i >= 0) all[i] = cert;
  else all.push(cert);
  writeFileCollection("certificates", all);
}

export async function deleteCertificate(id: string) {
  try {
    await db.certificate.delete({ where: { id } });
    return;
  } catch (e) {
    writeFailed("write", e);
  }
  const all = readFileCollection<StoredCertificate>("certificates", seedCertificates);
  writeFileCollection(
    "certificates",
    all.filter((c) => c.id !== id)
  );
}

/* ── contact messages ─────────────────────────────────────────────────── */

/** Newest first; `limit` for a preview. */
export async function getStoredMessages(limit?: number): Promise<StoredMessage[]> {
  try {
    const rows = await db.contactMessage.findMany({
      orderBy: { createdAt: "desc" },
      take: limit,
    });
    return rows.map(toMessage);
  } catch (e) {
    readFailed("messages", e);
  }
  return readFileCollection<StoredMessage>("messages", () => [])
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
    .slice(0, limit);
}

/** How many messages there are and how many are unread, without loading them. */
export const getMessageCounts = cache(async (): Promise<{ total: number; unread: number }> => {
  try {
    const [total, unread] = await Promise.all([
      db.contactMessage.count(),
      db.contactMessage.count({ where: { read: false } }),
    ]);
    return { total, unread };
  } catch (e) {
    readFailed("message counts", e);
  }
  const all = readFileCollection<StoredMessage>("messages", () => []);
  return { total: all.length, unread: all.filter((m) => !m.read).length };
});

/** True when the message is stored somewhere durable; the route tells the visitor otherwise. */
export async function addMessage(
  msg: Omit<StoredMessage, "id" | "read" | "createdAt">
): Promise<boolean> {
  try {
    await db.contactMessage.create({ data: { ...msg, read: false } });
    return true;
  } catch (e) {
    writeFailed("write", e);
  }
  const all = readFileCollection<StoredMessage>("messages", () => []);
  all.unshift({
    ...msg,
    id: newId("msg"),
    read: false,
    createdAt: new Date().toISOString(),
  });
  return writeFileCollection("messages", all);
}

export async function setMessageRead(id: string, read: boolean) {
  try {
    await db.contactMessage.update({ where: { id }, data: { read } });
    return;
  } catch (e) {
    writeFailed("write", e);
  }
  const all = readFileCollection<StoredMessage>("messages", () => []);
  const m = all.find((x) => x.id === id);
  if (m) m.read = read;
  writeFileCollection("messages", all);
}

export async function deleteMessage(id: string) {
  try {
    await db.contactMessage.delete({ where: { id } });
    return;
  } catch (e) {
    writeFailed("write", e);
  }
  const all = readFileCollection<StoredMessage>("messages", () => []);
  writeFileCollection(
    "messages",
    all.filter((m) => m.id !== id)
  );
}

/* ── uncached readers ─────────────────────────────────────────────────────
   For the admin's saves, which build the new record on top of the stored
   one and must not start from an hour-old copy. */

export const getFreshProject = readStoredProject;
export const getFreshArticle = readStoredArticle;
export const getFreshCertificates = readStoredCertificates;

/* ── cached readers ───────────────────────────────────────────────────────
   Every public page used to query Postgres on every request — a ~300 ms
   round trip per render, a multi-second cold start after idle, and no
   back/forward cache because nothing could be marked cacheable. Reads are
   now memoised for an hour under one tag; every admin write calls
   revalidateTag(CONTENT_TAG), so a save is visible on the next request.
   Engagement counters (views/likes) live in counter-store and stay live. */

export const CONTENT_TAG = "content";
const CACHE: { tags: string[]; revalidate: number } = { tags: [CONTENT_TAG], revalidate: 3600 };

/* Part of every cache key. Vercel keeps cached reads across deployments, so
   a deploy that changes stored content outside the panel (the build step in
   scripts/apply-text-corrections.mjs) would render from the old copy for up
   to an hour. Bumping this makes that deploy read fresh. */
const CACHE_VERSION = "2026-12-04";

export const getStoredProjects = unstable_cache(readStoredProjects, ["content:projects", CACHE_VERSION], CACHE);
export const getStoredProject = unstable_cache(readStoredProject, ["content:project", CACHE_VERSION], CACHE);
export const getStoredProjectBySlug = unstable_cache(readStoredProjectBySlug, ["content:project-by-slug", CACHE_VERSION], CACHE);
export const getStoredArticles = unstable_cache(readStoredArticles, ["content:articles", CACHE_VERSION], CACHE);
export const getStoredArticle = unstable_cache(readStoredArticle, ["content:article", CACHE_VERSION], CACHE);
export const getStoredExperiences = unstable_cache(readStoredExperiences, ["content:experiences", CACHE_VERSION], CACHE);
export const getStoredStats = unstable_cache(readStoredStats, ["content:stats", CACHE_VERSION], CACHE);
export const getStoredCertificates = unstable_cache(readStoredCertificates, ["content:certificates", CACHE_VERSION], CACHE);

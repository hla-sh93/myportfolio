"use server";

/**
 * Admin server actions — every mutation goes through here.
 * Auth-guarded via the session; writes hit the file-backed content store
 * and revalidate the public pages that render the touched collection.
 */
import { auth, signOut } from "@/auth";
import { isAdmin } from "@/lib/admin-guard";
import { blurForUrl } from "@/lib/blur";
import {
  CONTENT_TAG,
  type MediaItem,
  type ProjectLink,
  type StoredArticle,
  type StoredCertificate,
  type StoredExperience,
  type StoredStat,
  deleteArticle as storeDeleteArticle,
  deleteCertificate as storeDeleteCertificate,
  deleteExperience as storeDeleteExperience,
  deleteMessage as storeDeleteMessage,
  deleteProject as storeDeleteProject,
  getStoredArticle,
  getStoredCertificates,
  getStoredProject,
  getStoredProjects,
  getStoredArticles,
  newId,
  normaliseLinks,
  saveStats as storeSaveStats,
  setMessageRead,
  upsertArticle,
  upsertCertificate,
  upsertExperience,
  upsertProject,
} from "@/lib/content-store";
import { readMinutes } from "@/lib/content";
import {
  applyBundledCorrections,
  syncContentFromBundle,
  type CorrectionsReport,
  type SyncMode,
  type SyncReport,
} from "@/lib/content-sync";
import {
  articleInputSchema,
  certificateInputSchema,
  experienceSchema,
  firstIssue,
  idSchema,
  projectInputSchema,
  statsSchema,
} from "@/lib/admin-schemas";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { redirect } from "next/navigation";

class Unauthorized extends Error {}

async function requireAdmin() {
  const session = await auth();
  if (!isAdmin(session)) throw new Unauthorized();
  return session;
}

type Fail = { ok: false; error: string };
export type ActionResult<T extends object = object> = ({ ok: true } & T) | Fail;

/**
 * The sentence the panel shows for a failed write. Next replaces a thrown
 * server-action error with an opaque digest in production, which left the
 * panel blaming the session for a duplicate slug; and passing the raw
 * database message on told the browser about table and column names.
 */
function describeError(action: string, e: unknown): string {
  if (e instanceof Unauthorized) return "Your session has expired. Sign in again.";
  if (e instanceof Invalid) return e.message;
  const code = (e as { code?: unknown } | null)?.code;
  if (code === "P2002") {
    const target = String((e as { meta?: { target?: unknown } }).meta?.target ?? "");
    return target.includes("slug")
      ? "That slug is already used by another entry. Choose a different one."
      : "An entry with the same unique value already exists.";
  }
  if (code === "P2025") return "That entry no longer exists. Reload the page.";
  console.error(`[admin] ${action} failed`, e);
  return "The server could not save this. Try again, and if it keeps failing check the database connection.";
}

/** Runs an admin mutation: session check, then the work, failures as data. */
async function run<T extends object>(
  action: string,
  work: () => Promise<T>
): Promise<ActionResult<T>> {
  try {
    await requireAdmin();
    const result = await work();
    return { ok: true, ...result };
  } catch (e) {
    return { ok: false, error: describeError(action, e) };
  }
}

/** Parses or fails with the first problem as a sentence. */
class Invalid extends Error {}
function parse<S extends z.ZodType>(schema: S, input: unknown): z.infer<S> {
  const result = schema.safeParse(input);
  if (!result.success) throw new Invalid(firstIssue(result.error));
  return result.data;
}

function revalidateAll() {
  // Drop the memoised content reads first, then re-render every route that
  // rendered from them. revalidatePath with "layout" walks the whole subtree.
  updateTag(CONTENT_TAG);
  revalidatePath("/", "layout");
}

/* ── auth ─────────────────────────────────────────────────────────────── */

export async function signOutAction() {
  await signOut({ redirect: false });
  redirect("/admin/login");
}

/* ── content import ───────────────────────────────────────────────────── */

/**
 * Imports the JSON content shipped with this deployment into the database.
 * Runs here rather than from a local script because the database is only
 * reachable from the deployment. Upsert only — nothing is removed.
 */
/**
 * Returns the failure instead of throwing it: a production build replaces a
 * thrown message with an opaque digest, and "no database configured" is
 * exactly what the admin needs to read.
 */
export async function syncContentAction(
  mode: SyncMode = "missing"
): Promise<{ report: SyncReport } | { error: string }> {
  await requireAdmin();
  if (mode !== "missing" && mode !== "overwrite") return { error: "Unknown import mode" };
  try {
    const report = await syncContentFromBundle(mode);
    revalidateAll();
    return { report };
  } catch (e) {
    console.error("[sync] import failed", e);
    return { error: e instanceof Error ? e.message : "Import failed" };
  }
}

/** Applies the reviewed wording fixes shipped with this deployment. */
export async function applyCorrectionsAction(): Promise<ActionResult<{ report: CorrectionsReport }>> {
  return run("applyCorrections", async () => {
    const report = await applyBundledCorrections();
    revalidateAll();
    return { report };
  });
}

/* ── projects ─────────────────────────────────────────────────────────── */

export type ProjectInput = z.input<typeof projectInputSchema>;

/** "play|https://…" per line, from the textarea the panel renders. */
function parseLinks(raw?: string): ProjectLink[] {
  if (!raw) return [];
  return normaliseLinks(
    raw
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const at = line.indexOf("|");
        return at === -1
          ? { type: "site", url: line }
          : { type: line.slice(0, at).trim(), url: line.slice(at + 1).trim() };
      })
  );
}

const splitList = (s: string) =>
  s.split(",").map((x) => x.trim()).filter(Boolean);

export async function saveProjectAction(raw: ProjectInput) {
  return run("saveProject", async () => {
    const input = parse(projectInputSchema, raw);
    const id = input.id || newId("proj");
    if ((await getStoredProjects()).some((p) => p.slug === input.slug && p.id !== id)) {
      throw new Invalid("That slug is already used by another project. Choose a different one.");
    }
    const existing = input.id ? await getStoredProject(input.id) : null;

    const urls = input.mediaUrls
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean);

    /* A picture that stays keeps its id wherever it moves to; a new one takes
       the first number nothing else is using. Numbering purely by position
       handed a new picture the id of one that had merely been reordered, the
       two collided inside a single insert, and the gallery was lost. */
    const taken = new Set(
      urls
        .map((url) => existing?.media.find((m) => m.url === url)?.id)
        .filter((x): x is string => Boolean(x))
    );
    let counter = 0;
    const freshId = () => {
      let candidate = `${id}-m${++counter}`;
      while (taken.has(candidate)) candidate = `${id}-m${++counter}`;
      taken.add(candidate);
      return candidate;
    };

    const media: MediaItem[] = urls
      .map((url, i) => {
        const prev = existing?.media.find((m) => m.url === url);
        const measured = input.mediaMeta?.[url];
        return {
          id: prev?.id ?? freshId(),
          url,
          type: url.toLowerCase().endsWith(".mp4") ? "VIDEO" : "IMAGE",
          altEn: `${input.titleEn} — ${i + 1}`,
          altAr: `${input.titleAr} — ${i + 1}`,
          order: i,
          // A freshly uploaded file knows its real size; anything else keeps
          // what was stored, and 1600×1200 is the last resort for a URL typed
          // in by hand.
          width: measured?.width ?? prev?.width ?? 1600,
          height: measured?.height ?? prev?.height ?? 1200,
        };
      });

    /* The placeholder follows the cover. A cover that did not change keeps the
       one it had, and a freshly uploaded one arrives with its own. Choosing a
       cover from pictures the project already holds brings neither, because a
       media row carries width and height and never carried a placeholder, so
       one is made from the picture itself rather than left empty.

       Note this compares the resolved cover, not the submitted field: a form
       that sends no cover at all falls back to the stored one, which is not a
       change and must not cost the placeholder. */
    const coverImage =
      input.coverImage || existing?.coverImage || "/images/placeholder.jpg";
    const blurDataUrl =
      coverImage === existing?.coverImage
        ? (existing?.blurDataUrl ?? null)
        : (input.coverBlurDataUrl ??
          input.mediaMeta?.[coverImage]?.blurDataUrl ??
          (await blurForUrl(coverImage)));

    const record = {
      id,
      slug: input.slug,
      titleEn: input.titleEn,
      titleAr: input.titleAr,
      descEn: input.descEn,
      descAr: input.descAr,
      // undefined means the caller did not send the field — keep what is
      // stored. An empty string is a deliberate clear.
      bodyEn: input.bodyEn === undefined ? (existing?.bodyEn ?? null) : input.bodyEn.trim() || null,
      bodyAr: input.bodyAr === undefined ? (existing?.bodyAr ?? null) : input.bodyAr.trim() || null,
      category: input.category,
      tags: splitList(input.tags),
      coverImage,
      blurDataUrl,
      client: input.client.trim() || null,
      role: input.role.trim() || null,
      liveUrl: null, // superseded by links; upsertProject keeps it in step
      links: parseLinks(input.links),
      tools: splitList(input.tools),
      year: input.year ? Number(input.year) : null,
      featured: input.featured,
      published: input.published,
      publishedAt: existing?.publishedAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      media,
    };

    await upsertProject(record);
    revalidateAll();
    return { id };
  });
}

export async function deleteProjectAction(id: string) {
  return run("deleteProject", async () => {
    await storeDeleteProject(parse(idSchema, id));
    revalidateAll();
    return {};
  });
}

/** Only these two columns can be flipped from the table. */
const toggleField = z.enum(["published", "featured"], { error: "Only published and featured can be toggled" });

export async function toggleProjectAction(id: string, field: "published" | "featured") {
  return run("toggleProject", async () => {
    const key = parse(toggleField, field);
    const p = await getStoredProject(parse(idSchema, id));
    if (!p) throw new Invalid("That project no longer exists. Reload the page.");
    await upsertProject({ ...p, [key]: !p[key], updatedAt: new Date().toISOString() });
    revalidateAll();
    return {};
  });
}

/* ── articles ─────────────────────────────────────────────────────────── */

export type ArticleInput = z.input<typeof articleInputSchema>;

export async function saveArticleAction(raw: ArticleInput) {
  return run("saveArticle", async () => {
    const input = parse(articleInputSchema, raw);
    const id = input.id || newId("art");
    if ((await getStoredArticles()).some((a) => a.slug === input.slug && a.id !== id)) {
      throw new Invalid("That slug is already used by another article. Choose a different one.");
    }
    const existing = input.id ? await getStoredArticle(input.id) : null;
    const article: StoredArticle = {
      id,
      slug: input.slug,
      titleEn: input.titleEn,
      titleAr: input.titleAr,
      excerptEn: input.excerptEn,
      excerptAr: input.excerptAr,
      bodyEn: input.bodyEn,
      bodyAr: input.bodyAr,
      coverImage: input.coverImage || "/images/placeholder.jpg",
      tags: splitList(input.tags),
      // Counted from the body; the field that took it by hand is gone.
      readTime: readMinutes(input.bodyEn),
      published: input.published,
      publishedAt: existing?.publishedAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await upsertArticle(article);
    revalidateAll();
    return { id };
  });
}

export async function deleteArticleAction(id: string) {
  return run("deleteArticle", async () => {
    await storeDeleteArticle(parse(idSchema, id));
    revalidateAll();
    return {};
  });
}

/* ── experiences ──────────────────────────────────────────────────────── */

export async function saveExperienceAction(raw: StoredExperience) {
  return run("saveExperience", async () => {
    const exp = parse(experienceSchema, raw);
    await upsertExperience({ ...exp, id: exp.id || newId("exp") });
    revalidateAll();
    return {};
  });
}

export async function deleteExperienceAction(id: string) {
  return run("deleteExperience", async () => {
    await storeDeleteExperience(parse(idSchema, id));
    revalidateAll();
    return {};
  });
}

/* ── stats (key highlights) ───────────────────────────────────────────── */

export async function saveStatsAction(raw: StoredStat[]) {
  return run("saveStats", async () => {
    const stats = parse(statsSchema, raw);
    await storeSaveStats(stats.map((s) => ({ ...s, id: s.id || newId("stat") })));
    revalidateAll();
    return {};
  });
}

/* ── contact messages ─────────────────────────────────────────────────── */

export async function setMessageReadAction(id: string, read: boolean) {
  return run("setMessageRead", async () => {
    await setMessageRead(parse(idSchema, id), parse(z.boolean(), read));
    revalidatePath("/admin/messages");
    return {};
  });
}

export async function deleteMessageAction(id: string) {
  return run("deleteMessage", async () => {
    await storeDeleteMessage(parse(idSchema, id));
    revalidatePath("/admin/messages");
    return {};
  });
}

/* ── certificates ─────────────────────────────────────────────────────── */

/** The panel's draft keeps category as a plain string; the schema narrows it. */
type CertificateInput = Omit<z.input<typeof certificateInputSchema>, "category"> & { category: string };

export async function saveCertificateAction(raw: CertificateInput) {
  return run("saveCertificate", async () => {
    const input = parse(certificateInputSchema, raw);
    const id = input.id || newId("cert");
    const url = input.url.trim();
    // The picture's size and placeholder belong to its url: an edit that keeps
    // the picture keeps them. Saving used to reset every certificate to
    // 1200×900 with no placeholder, which one edit of a date would have done
    // to all seventeen.
    const existing = input.id
      ? (await getStoredCertificates()).find((c) => c.id === input.id)
      : undefined;
    const samePicture = existing !== undefined && existing.url === url;
    const cert: StoredCertificate = {
      id,
      title: input.title.trim(),
      issuer: input.issuer.trim() || null,
      date: input.date.trim() || null,
        category: input.category,
      url,
      width: samePicture ? existing.width : 1200,
      height: samePicture ? existing.height : 900,
      blurDataUrl: samePicture ? existing.blurDataUrl : await blurForUrl(url),
      order: Number(input.order) || 0,
    };
    await upsertCertificate(cert);
    revalidateAll();
    return { id };
  });
}

export async function deleteCertificateAction(id: string) {
  return run("deleteCertificate", async () => {
    await storeDeleteCertificate(parse(idSchema, id));
    revalidateAll();
    return {};
  });
}

/**
 * Pushes the content bundled with the deployment into the database.
 *
 * Content is authored in the repo as JSON and served from Postgres, and
 * scripts/migrate-to-db.mjs normally carries it across. That script only
 * works from a machine that can reach the database, which this one cannot —
 * the Neon endpoint times out on her network, over both WebSocket and HTTPS.
 * Vercel has no such problem, so the import runs there instead: the admin
 * presses a button and the deployed instance does the write.
 *
 * The JSON is imported statically rather than read from disk, because files
 * outside public/ are not guaranteed to survive into a serverless bundle.
 *
 * Two modes, chosen by the admin in a confirm step:
 * - "missing" (the default) adds only entries the database does not have,
 *   matched by id or slug, so nothing edited in the panel is touched;
 * - "overwrite" also replaces existing entries with the repo version. Even
 *   then gallery items added in the panel are kept, and nothing is deleted.
 */
import "server-only";
import {
  applyTextCorrection,
  listDatabaseKeys,
  type CorrectionOutcome,
  type TextCorrection,
  upsertArticle,
  upsertProject,
  type StoredArticle,
  type StoredProject,
} from "@/lib/content-store";
import projectsJson from "../../data/projects.json";
import articlesJson from "../../data/articles.json";
import correctionsJson from "../../data/text-corrections.json";

export type SyncMode = "missing" | "overwrite";

export type SyncReport = {
  mode: SyncMode;
  created: number;
  updated: number;
  skipped: number;
  failed: string[];
};

type Keyed = { id: string; slug: string };

function indexKeys(rows: Keyed[]) {
  return { ids: new Set(rows.map((r) => r.id)), slugs: new Set(rows.map((r) => r.slug)) };
}

export async function syncContentFromBundle(mode: SyncMode = "missing"): Promise<SyncReport> {
  const report: SyncReport = { mode, created: 0, updated: 0, skipped: 0, failed: [] };
  const existing = await listDatabaseKeys();

  async function importAll<T extends Keyed>(
    kind: "project" | "article",
    items: T[],
    have: Keyed[],
    write: (item: T) => Promise<void>
  ) {
    const { ids, slugs } = indexKeys(have);
    for (const item of items) {
      const exists = ids.has(item.id) || slugs.has(item.slug);
      if (exists && mode === "missing") {
        report.skipped++;
        continue;
      }
      // The same slug under another id would be a second row for one URL;
      // the unique index refuses it, and the reason belongs in the report.
      if (exists && !ids.has(item.id)) {
        report.failed.push(`${kind} ${item.slug}: the slug belongs to an entry created in the panel`);
        continue;
      }
      try {
        await write(item);
        if (exists) report.updated++;
        else report.created++;
      } catch (error) {
        // The driver's own message names tables and columns; it goes to the log.
        console.error(`[sync] ${kind} ${item.slug} failed`, error);
        report.failed.push(`${kind} ${item.slug}: the database refused it (details in the server log)`);
      }
    }
  }

  await importAll("project", projectsJson as unknown as StoredProject[], existing.projects, (p) =>
    upsertProject(p, { keepOtherMedia: true })
  );
  await importAll("article", articlesJson as unknown as StoredArticle[], existing.articles, (a) =>
    upsertArticle(a)
  );

  return report;
}

export type CorrectionsReport = Record<CorrectionOutcome, number> & {
  /** Entries whose sentence was edited in the panel, so they were skipped. */
  skipped: string[];
};

/**
 * Applies the reviewed wording fixes in data/text-corrections.json to the
 * live entries, sentence by sentence. Unlike the "replace" import it never
 * overwrites a whole entry: a sentence the owner has changed is skipped.
 */
export async function applyBundledCorrections(): Promise<CorrectionsReport> {
  const report: CorrectionsReport = { applied: 0, already: 0, changed: 0, missing: 0, skipped: [] };
  const all = correctionsJson as TextCorrection[];
  for (const [i, c] of all.entries()) {
    const outcome = await applyTextCorrection(c, all.slice(i + 1));
    report[outcome]++;
    if (outcome === "changed" || outcome === "missing") {
      report.skipped.push(`${c.file} ${c.id} ${c.field}: «${c.from.slice(0, 40)}…» (${outcome})`);
    }
  }
  return report;
}

export const BUNDLED_CORRECTIONS = (correctionsJson as TextCorrection[]).length;


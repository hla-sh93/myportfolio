/**
 * Applies data/text-corrections.json to the live database, before the
 * production build renders the pages.
 *
 * The same rules as the panel's "Apply wording corrections":
 *  - a correction replaces one exact sentence, and only while that original
 *    sentence is still there, exactly once;
 *  - a sentence edited in the panel since is skipped and logged, never
 *    overwritten;
 *  - a correction already in place is recognised and left alone, so every
 *    build can run this and the second run changes nothing.
 *
 * Runs only on Vercel production builds (VERCEL_ENV=production) with a
 * database configured. Preview builds, CI and local builds skip it, so an
 * unmerged branch can never write to the live content.
 *
 * It never fails the build: an error is logged and the build carries on
 * with the content as it is.
 *
 *   node scripts/apply-text-corrections.mjs            # production only
 *   node scripts/apply-text-corrections.mjs --dry-run  # report, write nothing
 */
import fs from "node:fs";
import { pathToFileURL } from "node:url";

/** Only copy fields, never slugs, ids or flags (same list as content-store). */
export const CORRECTABLE = {
  projects: ["titleAr", "descAr", "bodyAr", "titleEn", "descEn", "bodyEn"],
  articles: ["titleAr", "excerptAr", "bodyAr", "titleEn", "excerptEn", "bodyEn"],
  experiences: ["descAr", "descEn"],
};

/**
 * True when a later correction to the same field has already rewritten this
 * sentence again: neither this fix's original nor its wording is left, but
 * the later fix's wording is. That is "already applied", not a panel edit.
 */
export function supersededLater(corrections, i, current) {
  const c = corrections[i];
  if (current.includes(c.from)) return false;
  return corrections
    .slice(i + 1)
    .some((l) => l.file === c.file && l.id === c.id && l.field === c.field && current.includes(l.to) && overlaps(c.to, l.from));
}

/** Whether two passages share a run of at least 20 characters. */
function overlaps(a, b) {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (short.length < 20) return long.includes(short);
  for (let i = 0; i + 20 <= short.length; i += 5) if (long.includes(short.slice(i, i + 20))) return true;
  return false;
}

/**
 * Pure: given the corrections and the current rows, decide every outcome and
 * the final value of each changed field. Corrections apply in file order, so
 * a later one can build on an earlier one in the same field.
 *
 * @param {Array<{file:string,id:string,field:string,from:string,to:string}>} corrections
 * @param {Record<string, Map<string, Record<string, unknown>>>} rows  file -> id -> row
 */
export function planCorrections(corrections, rows) {
  const report = { applied: 0, already: 0, changed: 0, missing: 0, skipped: [] };
  const updates = new Map(); // `${file}\u0000${id}` -> { file, id, data }
  for (const [i, c] of corrections.entries()) {
    const row = CORRECTABLE[c.file]?.includes(c.field) ? rows[c.file]?.get(c.id) : undefined;
    const key = `${c.file}\u0000${c.id}`;
    const current = updates.get(key)?.data[c.field] ?? row?.[c.field];
    let outcome;
    if (typeof current !== "string") outcome = "missing";
    // Checked first: a fix can contain its own original text.
    else if (current.includes(c.to) || supersededLater(corrections, i, current)) outcome = "already";
    else if (current.split(c.from).length === 2) {
      const next = current.replace(c.from, () => c.to);
      const u = updates.get(key) ?? { file: c.file, id: c.id, data: {} };
      u.data[c.field] = next;
      updates.set(key, u);
      outcome = "applied";
    } else outcome = "changed";
    report[outcome]++;
    if (outcome === "changed" || outcome === "missing") {
      report.skipped.push(`${c.file} ${c.id} ${c.field} (${outcome}): ${c.from.slice(0, 60)}`);
    }
  }
  return { report, updates: [...updates.values()] };
}

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  if (process.env.VERCEL_ENV !== "production" && !dryRun) {
    console.log("[text-corrections] not a production build, skipped");
    return;
  }
  if (!process.env.DATABASE_URL) {
    console.log("[text-corrections] no DATABASE_URL, skipped");
    return;
  }

  const corrections = JSON.parse(fs.readFileSync("data/text-corrections.json", "utf8"));
  const { PrismaClient } = await import("@prisma/client");
  const { PrismaNeon } = await import("@prisma/adapter-neon");
  const db = new PrismaClient({ adapter: new PrismaNeon({ connectionString: process.env.DATABASE_URL }) });
  const models = { projects: db.project, articles: db.article, experiences: db.experience };

  try {
    // Three reads, one per table, instead of one per correction.
    const rows = {};
    for (const [file, fields] of Object.entries(CORRECTABLE)) {
      const ids = [...new Set(corrections.filter((c) => c.file === file).map((c) => c.id))];
      const select = Object.fromEntries([["id", true], ...fields.map((f) => [f, true])]);
      const found = ids.length ? await models[file].findMany({ where: { id: { in: ids } }, select }) : [];
      rows[file] = new Map(found.map((r) => [r.id, r]));
    }

    const { report, updates } = planCorrections(corrections, rows);
    if (!dryRun) {
      for (const u of updates) await models[u.file].update({ where: { id: u.id }, data: u.data });
    }
    console.log(
      `[text-corrections] ${dryRun ? "(dry run) " : ""}${report.applied} applied in ${updates.length} entries, ` +
        `${report.already} already in place, ${report.changed} changed in the panel, ${report.missing} missing`
    );
    for (const s of report.skipped) console.log(`[text-corrections] skipped: ${s}`);
  } finally {
    await db.$disconnect();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((error) => {
    // Never fail the build over this: the site still deploys as it is.
    console.error("[text-corrections] failed, content left as it is:", error?.message ?? error);
  });
}

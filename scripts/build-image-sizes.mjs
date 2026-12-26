/**
 * Writes the smaller copies of every site picture, before the build.
 *
 * The hosting plan's on-demand image resizing has a monthly quota. When it ran
 * out, every size not already cached answered 402 and phones showed empty
 * cards. These copies are plain static files, so nothing can run out.
 *
 *   public/images/projects/x/1.webp → public/images/sized/640/projects/x/1.webp
 *
 * src/lib/image-loader.ts picks between them; the widths there and here must
 * match. The output is git-ignored and rebuilt by `npm run build`. A copy newer
 * than its source is kept, so a second local run is quick.
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";

const ROOT = path.join(process.cwd(), "public", "images");
const OUT = path.join(ROOT, "sized");
const WIDTHS = [640, 1200];
const QUALITY = 78;
// share: fetched directly by social platforms. uploads: local dev only.
const SKIP = new Set(["sized", "share", "uploads"]);

async function* walk(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (dir !== ROOT || !SKIP.has(entry.name)) yield* walk(full);
    } else if (entry.name.endsWith(".webp")) {
      yield full;
    }
  }
}

/** Both copies of one picture, decoded once: the small one comes from the large. */
async function resize(source) {
  const from = await fs.stat(source);
  const targets = WIDTHS.map((w) => path.join(OUT, String(w), path.relative(ROOT, source)));
  const existing = await Promise.all(targets.map((t) => fs.stat(t).catch(() => null)));
  if (existing.every((t) => t && t.size > 0 && t.mtimeMs >= from.mtimeMs)) return 0;

  const { data, info } = await sharp(source)
    .resize({ width: Math.max(...WIDTHS), withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (const [i, width] of WIDTHS.entries()) {
    const small = await sharp(data, {
      raw: { width: info.width, height: info.height, channels: info.channels },
    })
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: QUALITY, effort: 3 })
      .toBuffer();
    await fs.mkdir(path.dirname(targets[i]), { recursive: true });
    // A source already this small can come out heavier; keep the lighter one.
    await fs.writeFile(
      targets[i],
      small.length < from.size ? small : await fs.readFile(source)
    );
  }
  return WIDTHS.length;
}

const started = Date.now();
const jobs = [];
for await (const source of walk(ROOT)) {
  jobs.push(source);
}

const total = jobs.length * WIDTHS.length;
let written = 0;
await Promise.all(
  Array.from({ length: Math.min(4, os.availableParallelism()) }, async () => {
    for (let job = jobs.pop(); job; job = jobs.pop()) {
      const count = await resize(job);
      written += count;
    }
  })
);

console.log(
  `[images] ${total} sized copies ready, ${written} written, ${((Date.now() - started) / 1000).toFixed(1)}s`
);

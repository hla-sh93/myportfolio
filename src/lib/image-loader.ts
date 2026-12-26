/**
 * Picks the file `next/image` downloads: a ready-made copy instead of the
 * host's on-demand resizer, whose monthly quota ran out and left phones with
 * empty cards. scripts/build-image-sizes.mjs writes the copies at build time;
 * the widths here and there must match.
 *
 * The original is served for wide screens, for the full-screen viewer
 * (quality 90), for admin uploads (already capped at 2400px WebP), and in
 * development, where the copies may not exist yet.
 */
const WIDTHS = [640, 1200];

export default function imageLoader({
  src,
  width,
  quality,
}: {
  src: string;
  width: number;
  quality?: number;
}): string {
  if (
    process.env.NODE_ENV === "development" ||
    (quality ?? 75) >= 90 ||
    !src.startsWith("/images/") ||
    src.startsWith("/images/uploads/") ||
    !src.endsWith(".webp")
  ) {
    return src;
  }
  const size = WIDTHS.find((w) => w >= width);
  return size ? src.replace("/images/", `/images/sized/${size}/`) : src;
}

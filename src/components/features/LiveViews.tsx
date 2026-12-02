"use client";

import { formatNumber } from "@/lib/format";
import { useLiveCounts } from "@/lib/live-counters";

/** A view count that starts from the prerendered number and turns live. */
export function LiveViews({
  type,
  slug,
  initial,
  locale,
}: {
  type: "project" | "article";
  slug: string;
  initial: number;
  locale: string;
}) {
  const live = useLiveCounts(type, slug);
  return <span className="tabular-nums">{formatNumber(live?.views ?? initial, locale)}</span>;
}

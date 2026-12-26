"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * Current view and like counts, read in the browser.
 *
 * The pages are prerendered and cached for an hour, so a count rendered
 * into them is up to an hour old: a visitor liked a piece, saw 13, reloaded
 * and saw 12 again. The page still renders its cached number (no layout
 * shift, works without JS); this store replaces it with the live one.
 *
 * One request per piece per page load, shared by every component showing
 * that piece's numbers; a like or a counted view updates it in place.
 */
export type Counts = { views: number; likes: number };
type Kind = "project" | "article";

const values = new Map<string, Counts>();
const requested = new Set<string>();
const listeners = new Set<() => void>();
const id = (type: Kind, slug: string) => `${type}:${slug}`;

function emit() {
  listeners.forEach((l) => l());
}

/** Called with the counts a POST to /api/track returned. */
export function publishCounts(type: Kind, slug: string, counts: Counts) {
  values.set(id(type, slug), counts);
  emit();
}

function load(type: Kind, slug: string) {
  const key = id(type, slug);
  if (requested.has(key)) return;
  requested.add(key);
  fetch(`/api/track?type=${type}&slug=${encodeURIComponent(slug)}`, { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((data: Counts | null) => {
      // A like or view published meanwhile is newer than this read.
      if (data && !values.has(key)) publishCounts(type, slug, data);
    })
    .catch(() => {
      /* keep the prerendered number */
    });
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}

/** The live counts, or null until they arrive (render the cached ones meanwhile). */
export function useLiveCounts(type: Kind, slug: string, enabled = true): Counts | null {
  useEffect(() => {
    if (enabled) load(type, slug);
  }, [type, slug, enabled]);
  return useSyncExternalStore(
    subscribe,
    () => values.get(id(type, slug)) ?? null,
    () => null
  );
}

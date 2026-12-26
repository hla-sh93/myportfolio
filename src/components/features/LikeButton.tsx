"use client";

import { publishCounts, useLiveCounts } from "@/lib/live-counters";
import { readStorage, removeStorage, writeStorage } from "@/lib/safe-storage";
import { cn } from "@/lib/utils";
import { AnimatePresence, motion } from "framer-motion";
import { Heart } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";

/** Another tab liking the same piece updates this one. */
function subscribeToStorage(onChange: () => void) {
  window.addEventListener("storage", onChange);
  return () => window.removeEventListener("storage", onChange);
}

interface LikeButtonProps {
  /** Content slug — counters are keyed by (type, slug) */
  slug: string;
  type?: "project" | "article";
  initialCount?: number;
  /**
   * overlay — icon-only circle for image corners (store-style)
   * pill    — icon + count, for detail pages
   */
  variant?: "overlay" | "pill";
  className?: string;
}

export function LikeButton({
  slug,
  type = "project",
  initialCount = 0,
  variant = "pill",
  className,
}: LikeButtonProps) {
  const t = useTranslations("a11y");
  const key = `liked:${type}:${slug}`;
  // What this browser remembers (false on the server and before hydration),
  // and, once the visitor clicks, what they just chose.
  const remembered = useSyncExternalStore(
    subscribeToStorage,
    () => readStorage("local", key) !== null,
    () => false
  );
  const [choice, setLiked] = useState<boolean | null>(null);
  const liked = choice ?? remembered;
  // The prerendered number until the live one arrives; a click overrides both.
  // The overlay shows no number, so it does not ask for one: a grid of cards
  // used to send one request per card on every visit.
  const live = useLiveCounts(type, slug, variant === "pill");
  const [clicked, setCount] = useState<number | null>(null);
  const count = clicked ?? live?.likes ?? initialCount;
  const [loading, setLoading] = useState(false);

  const toggleLike = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (loading) return;
    setLoading(true);

    const prevLiked = liked;
    const prevCount = count;
    setLiked(!prevLiked);
    setCount(Math.max(0, prevLiked ? prevCount - 1 : prevCount + 1));

    try {
      const res = await fetch("/api/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          slug,
          action: prevLiked ? "unlike" : "like",
        }),
      });
      if (!res.ok) throw new Error("track failed");
      const data = await res.json();
      setCount(data.likes);
      publishCounts(type, slug, data);
      // A failed write (blocked storage) must not roll the like back: the
      // server already counted it, and a second click would count it twice.
      if (!prevLiked) writeStorage("local", key, "1");
      else removeStorage("local", key);
    } catch {
      setLiked(prevLiked);
      setCount(prevCount);
    } finally {
      setLoading(false);
    }
  };

  const heart = (
    <span className="relative">
      <Heart
        className={cn(
          "transition-transform duration-200 group-hover/like:scale-110",
          variant === "overlay" ? "h-[18px] w-[18px]" : "h-4 w-4",
          liked && "fill-current"
        )}
      />
      <AnimatePresence>
        {liked && (
          <motion.span
            initial={{ scale: 0, opacity: 0.6 }}
            animate={{ scale: 2.2, opacity: 0 }}
            exit={{ opacity: 0, scale: 0 }}
            transition={{ duration: 0.45 }}
            className="absolute inset-0 rounded-full bg-red-500"
          />
        )}
      </AnimatePresence>
    </span>
  );

  if (variant === "overlay") {
    // Store-style favorite: white circle on the image, icon only
    return (
      <button
        onClick={toggleLike}
        disabled={loading}
        aria-label={liked ? t("unlike") : t("like")}
        aria-pressed={liked}
        className={cn(
          "group/like flex h-10 w-10 cursor-pointer items-center justify-center rounded-full",
          "bg-white/95 shadow-md backdrop-blur-sm transition-all duration-200",
          "hover:scale-105 active:scale-95",
          liked ? "text-red-500" : "text-gray-700 hover:text-red-500",
          className
        )}
      >
        {heart}
      </button>
    );
  }

  return (
    <button
      onClick={toggleLike}
      disabled={loading}
      aria-label={liked ? t("unlike") : t("like")}
      aria-pressed={liked}
      className={cn(
        "group/like flex cursor-pointer items-center justify-center gap-2 rounded-full border px-4 py-2 transition-colors",
        "border-border bg-surface/60 backdrop-blur-md hover:border-accent/40",
        liked ? "text-red-500" : "text-text-secondary",
        className
      )}
    >
      {heart}
      <span className="text-sm font-semibold tabular-nums">{count}</span>
    </button>
  );
}

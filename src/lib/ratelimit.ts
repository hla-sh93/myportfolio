import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface RateLimitResult {
  success: boolean;
  /** Maximum number of requests allowed in the window. */
  limit: number;
  /** Number of remaining requests in the current window. */
  remaining: number;
  /** Unix timestamp (ms) when the current window resets. */
  reset: number;
}

// ---------------------------------------------------------------------------
// Development mock
// ---------------------------------------------------------------------------

/**
 * In development mode we skip actual Redis calls so that the app works
 * without Upstash credentials set up locally.
 */
const isDev = process.env.NODE_ENV === "development";

function createMockRateLimiter(): { limit: (id: string) => Promise<RateLimitResult> } {
  return {
    async limit(): Promise<RateLimitResult> {
      return {
        success: true,
        limit: Infinity,
        remaining: Infinity,
        reset: Date.now() + 60_000,
      };
    },
  };
}

// ---------------------------------------------------------------------------
// Redis client (shared, lazy singleton)
// ---------------------------------------------------------------------------

function getRedis(): Redis | null {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return new Redis({ url, token });
}

// ---------------------------------------------------------------------------
// In-memory fallback
// ---------------------------------------------------------------------------

/**
 * Used when Upstash isn't configured. Per-instance only (a serverless
 * function keeps its own map), so it stops a single-source burst but is not
 * a substitute for the shared store. Getting here in production is logged
 * once so the missing configuration is visible and not silently tolerated —
 * the previous version threw at import time, which took the whole route down.
 */
let warnedNoRedis = false;

function windowToMs(window: string): number {
  const m = /^(\d+)\s*(ms|s|m|h|d)$/.exec(window.trim());
  if (!m) return 60_000;
  const n = Number(m[1]);
  return { ms: n, s: n * 1e3, m: n * 60e3, h: n * 3600e3, d: n * 86400e3 }[m[2] as "ms" | "s" | "m" | "h" | "d"];
}

function createMemoryRateLimiter(
  requests: number,
  windowMs: number,
  warn = true,
): { limit: (id: string) => Promise<RateLimitResult> } {
  const hits = new Map<string, number[]>();
  return {
    async limit(id: string): Promise<RateLimitResult> {
      if (warn && !warnedNoRedis) {
        warnedNoRedis = true;
        console.warn("[ratelimit] UPSTASH_REDIS_REST_URL/TOKEN not set — using per-instance memory limiter");
      }
      const now = Date.now();
      const recent = (hits.get(id) ?? []).filter((t) => now - t < windowMs);
      const success = recent.length < requests;
      if (success) recent.push(now);
      hits.set(id, recent);
      // opportunistic cleanup so the map cannot grow without bound
      if (hits.size > 5000) for (const [k, v] of hits) if (!v.some((t) => now - t < windowMs)) hits.delete(k);
      return {
        success,
        limit: requests,
        remaining: Math.max(0, requests - recent.length),
        reset: (recent[0] ?? now) + windowMs,
      };
    },
  };
}

// ---------------------------------------------------------------------------
// Rate limiter factory
// ---------------------------------------------------------------------------

function createRateLimiter(
  requests: number,
  window: Parameters<typeof Ratelimit.slidingWindow>[1],
): { limit: (id: string) => Promise<RateLimitResult> } {
  if (isDev) {
    return createMockRateLimiter();
  }
  const redis = getRedis();
  if (!redis) {
    return createMemoryRateLimiter(requests, windowToMs(String(window)));
  }
  const ratelimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(requests, window),
    // Off: analytics keeps every caller's IP for months, for a chart nobody
    // reads. The counters alone expire with their window.
    analytics: false,
    prefix: "@upstash/ratelimit",
  });

  const local = createMemoryRateLimiter(requests, windowToMs(String(window)), false);

  return {
    async limit(id: string): Promise<RateLimitResult> {
      try {
        const { success, limit, remaining, reset } = await ratelimiter.limit(id);
        return { success, limit, remaining, reset };
      } catch (error) {
        // The shared store being down used to take the contact form and the
        // sign-in down with it. Counting here is weaker, not absent.
        console.error("[ratelimit] Upstash failed, counting in memory", error);
        return local.limit(id);
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Pre-configured rate limiters
// ---------------------------------------------------------------------------

/**
 * Contact form submissions: 5 requests per IP per hour.
 * Prevents spam while allowing legitimate re-submissions.
 */
export const contactRateLimit = createRateLimiter(5, "1 h");

/**
 * Project like actions: 10 requests per IP per minute.
 * Prevents rapid like-spam while allowing burst clicking.
 */
export const likeRateLimit = createRateLimiter(10, "1 m");

/**
 * General API endpoints: 100 requests per IP per minute.
 * Provides a broad ceiling for all other API routes.
 */
export const apiRateLimit = createRateLimiter(100, "1 m");

/** Admin uploads: 60 a minute, enough for three full galleries at once. */
export const uploadRateLimit = createRateLimiter(60, "1 m");

/**
 * Admin sign-in, three tiers:
 *
 * - per IP: 10 attempts per quarter hour, whatever the address;
 * - per IP and address: 5 per quarter hour, the tier a guesser at the admin
 *   address meets first;
 * - per address from anywhere: 200 a day, a last brake on a distributed
 *   guess.
 *
 * The address-only tier used to be 20 an hour: anyone who knew the admin
 * address could lock the admin out from a single machine. Now a lock-out
 * takes 200 attempts a day from many addresses (each IP stops at 10 per
 * quarter hour), while 200 bcrypt-cost guesses a day are no threat to a
 * real password.
 */
export const loginIpRateLimit = createRateLimiter(10, "15 m");
export const loginIpEmailRateLimit = createRateLimiter(5, "15 m");
export const loginEmailRateLimit = createRateLimiter(200, "1 d");

// ---------------------------------------------------------------------------
// Helper — get client identifier for rate limiting
// ---------------------------------------------------------------------------

/**
 * Derives a stable rate-limit key from the incoming request.
 * Falls back through x-forwarded-for → x-real-ip → "anonymous".
 *
 * @param request - The incoming Next.js Request object.
 * @returns A string identifier suitable for use as a rate-limit key.
 */
export function getRateLimitIdentifier(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    // x-forwarded-for may contain a comma-separated list; use the first IP.
    return forwarded.split(",")[0].trim();
  }

  const realIp = request.headers.get("x-real-ip");
  if (realIp) {
    return realIp.trim();
  }

  return "anonymous";
}

/**
 * Builds a standardised rate-limit response with appropriate headers.
 *
 * @param result    - The result returned by a rate limiter.
 * @param namespace - Optional namespace to prefix to the Retry-After header.
 * @returns A 429 Response if the limit was exceeded, otherwise null.
 */
export function buildRateLimitResponse(
  result: RateLimitResult,
  namespace = "global",
): Response | null {
  if (result.success) return null;

  const retryAfterSeconds = Math.ceil((result.reset - Date.now()) / 1000);

  return new Response(
    JSON.stringify({
      error: "Too many requests",
      message: `Rate limit exceeded. Please try again in ${retryAfterSeconds} second${retryAfterSeconds !== 1 ? "s" : ""}.`,
    }),
    {
      status: 429,
      headers: {
        "Content-Type": "application/json",
        "X-RateLimit-Limit": String(result.limit),
        "X-RateLimit-Remaining": String(result.remaining),
        "X-RateLimit-Reset": String(result.reset),
        "Retry-After": String(retryAfterSeconds),
        "X-RateLimit-Namespace": namespace,
      },
    },
  );
}

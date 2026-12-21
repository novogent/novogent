import type { BetterAuthRateLimitStorage } from "@better-auth/core";
import type { Database } from "@novogent/db";

// Better Auth's built-in memory store is process-wide. The plain and secure hosts of one
// workspace must share the same allowance, even when other workspaces use the same client IP.
const stores = new WeakMap<Database, BetterAuthRateLimitStorage>();
const MAX_ENTRIES = 100_000;

export function signInLimits(db: Database): BetterAuthRateLimitStorage {
  const found = stores.get(db);
  if (found) return found;
  const counters = new Map<string, { count: number; until: number }>();
  let sweepAt = 0;
  const storage: BetterAuthRateLimitStorage = {
    // No yield between reading and charging. One process owns the whole workspace.
    async consume(key, { window, max }) {
      const now = Date.now();
      if (now >= sweepAt) {
        for (const [id, counter] of counters) if (counter.until <= now) counters.delete(id);
        sweepAt = now + 1000;
      }
      const previous = counters.get(key);
      const current = previous && previous.until > now ? previous : undefined;
      if (current && current.count >= max)
        return { allowed: false, retryAfter: Math.ceil((current.until - now) / 1000) };
      // Never evict a live limit to admit another key.
      if (!previous && counters.size >= MAX_ENTRIES) return { allowed: false, retryAfter: 1 };
      counters.set(key, { count: (current?.count ?? 0) + 1, until: now + window * 1000 });
      return { allowed: true, retryAfter: null };
    },
  };
  stores.set(db, storage);
  return storage;
}

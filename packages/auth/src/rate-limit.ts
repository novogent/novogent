import type { BetterAuthRateLimitStorage } from "@better-auth/core";
import type { Database } from "@novogent/db";

// Better Auth's built-in memory store is process-wide. The plain and secure hosts of one
// workspace must share the same allowance, even when other workspaces use the same client IP.
const stores = new WeakMap<Database, BetterAuthRateLimitStorage>();
const MAX_ENTRIES = 100_000;
/** The live limits one address may hold: its caller writes the paths, and each path is one. */
const MAX_PER_ADDRESS = 100;

/** Better Auth's key is `<address>|<path>`. */
const addressOf = (key: string) => key.slice(0, key.indexOf("|"));

export function signInLimits(db: Database): BetterAuthRateLimitStorage {
  const found = stores.get(db);
  if (found) return found;
  const counters = new Map<string, { count: number; until: number }>();
  const held = new Map<string, number>();
  let sweepAt = 0;
  const storage: BetterAuthRateLimitStorage = {
    // No yield between reading and charging. One process owns the whole workspace.
    async consume(key, { window, max }) {
      const now = Date.now();
      if (now >= sweepAt) {
        held.clear();
        for (const [id, counter] of counters)
          if (counter.until <= now) counters.delete(id);
          else held.set(addressOf(id), (held.get(addressOf(id)) ?? 0) + 1);
        sweepAt = now + 1000;
      }
      const previous = counters.get(key);
      const current = previous && previous.until > now ? previous : undefined;
      if (current && current.count >= max)
        return { allowed: false, retryAfter: Math.ceil((current.until - now) / 1000) };
      // Never evict a live limit to admit another key.
      if (!previous) {
        const address = addressOf(key);
        const own = held.get(address) ?? 0;
        if (own >= MAX_PER_ADDRESS || counters.size >= MAX_ENTRIES)
          return { allowed: false, retryAfter: 1 };
        held.set(address, own + 1);
      }
      counters.set(key, { count: (current?.count ?? 0) + 1, until: now + window * 1000 });
      return { allowed: true, retryAfter: null };
    },
  };
  stores.set(db, storage);
  return storage;
}

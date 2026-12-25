import type { Database } from "@novogent/db";
import { putOff } from "@novogent/db/schema/put-off";
import { and, eq, like, lt, not, or } from "drizzle-orm";

import { PUT_OFF_MAX_MS, REMOVED_UNTIL, type PutOff } from "../schemas/put-off";

/** A card a Bot raised, as `put_off` names it; `CardDesk` alone reads and writes these. */
export const RAISED = "raised:";
/** Records are let go once they can no longer say anything about an open item. */
const KEPT_MS = 100 * 86_400_000;
/** What was removed has no time to pass, so its age decides. */
const REMOVED_KEPT_MS = 400 * 86_400_000;

/** A time in the past or more than a month on. */
export class PutOffTimeRefused extends Error {}

export function requirePutOffTime(until: number, now: number): void {
  if (until <= now || until - now > PUT_OFF_MAX_MS) throw new PutOffTimeRefused();
}

/** Lets go of a person's old records, each time they put something off. */
export async function dropOldPutOffs(
  db: Pick<Database, "delete">,
  userId: string,
  now: number,
): Promise<void> {
  await db
    .delete(putOff)
    .where(
      and(
        eq(putOff.userId, userId),
        or(
          lt(putOff.until, new Date(now - KEPT_MS)),
          and(
            eq(putOff.until, new Date(REMOVED_UNTIL)),
            lt(putOff.since, new Date(now - REMOVED_KEPT_MS)),
          ),
        ),
      ),
    );
}

/**
 * What each person put off of the things that wait for them. Only their own devices read it: the
 * item goes on waiting for everybody else, and no Bot hears of it.
 */
export class PutOffDesk {
  private readonly listeners = new Set<(userId: string) => void>();

  constructor(
    private readonly db: Database,
    private readonly now: () => number = Date.now,
  ) {}

  /** Calls `listener` with the person whose records changed. */
  subscribe(listener: (userId: string) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  async list(userId: string): Promise<PutOff[]> {
    const rows = await this.db
      .select()
      .from(putOff)
      .where(and(eq(putOff.userId, userId), not(like(putOff.item, `${RAISED}%`))));
    return rows.map(({ item, until, mark, since }) => ({
      item,
      until: until.getTime(),
      mark,
      since: since.getTime(),
    }));
  }

  async set(
    userId: string,
    { item, until, mark }: Pick<PutOff, "item" | "until" | "mark">,
  ): Promise<PutOff> {
    const now = this.now();
    if (until !== REMOVED_UNTIL) requirePutOffTime(until, now);
    const values = { until: new Date(until), mark, since: new Date(now), toldAt: null };
    await this.db.transaction(async (tx) => {
      await dropOldPutOffs(tx, userId, now);
      await tx
        .insert(putOff)
        .values({ userId, item, ...values })
        .onConflictDoUpdate({ target: [putOff.userId, putOff.item], set: values });
    });
    this.changed(userId);
    return { item, until, mark, since: now };
  }

  /** The item is back now. */
  async remove(userId: string, item: string): Promise<void> {
    await this.db.delete(putOff).where(and(eq(putOff.userId, userId), eq(putOff.item, item)));
    this.changed(userId);
  }

  private changed(userId: string): void {
    for (const listener of this.listeners) listener(userId);
  }
}

const desks = new WeakMap<Database, PutOffDesk>();

/** The one desk of the installation that owns `db`, so every open screen hears a change. */
export function putOffDesk(db: Database): PutOffDesk {
  let desk = desks.get(db);
  if (!desk) desks.set(db, (desk = new PutOffDesk(db)));
  return desk;
}

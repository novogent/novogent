import type { Database } from "@novogent/db";
import { memoryEnd } from "@novogent/db/schema/memory-notes";
import { endKey, type EndedSource } from "@novogent/memory";
import { and, desc, eq, inArray, lt } from "drizzle-orm";

import { companyZone } from "../company/clock";
import { dayKey } from "../schemas/time-zone";

// The last day a fact holds (ADR-026). The memory service keeps no date with a fact, so the day is
// Novogent's own record under the fact's memory and id. From the next day on the company's clock no
// Bot is given the fact, and its page lists it as ended, where a person brings it back or removes it.

type Reader = Pick<Database, "select">;

/** A fact's last day, whether a Bot inferred it, and whether it takes a person to end the fact. */
export interface FactEnd {
  until: string;
  guessed: boolean;
  asks: boolean;
}

/** The day it is on the company's clock. */
export const companyDay = async (db: Reader): Promise<string> =>
  dayKey(Date.now(), await companyZone(db));

/** The last days of these facts of one memory, by fact id; a fact without one is not in it. */
export async function readEnds(
  db: Reader,
  memory: string,
  ids: readonly string[],
): Promise<Map<string, FactEnd>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select()
    .from(memoryEnd)
    .where(and(eq(memoryEnd.memory, memory), inArray(memoryEnd.factId, [...ids])));
  return new Map(
    rows.map(({ factId, until, guessed, asks }) => [factId, { until, guessed, asks }]),
  );
}

/** Sets a fact's last day, or takes it away. */
export async function writeEndIn(
  tx: Pick<Database, "insert" | "delete">,
  memory: string,
  factId: string,
  end: FactEnd | null,
): Promise<void> {
  if (end === null) {
    await tx
      .delete(memoryEnd)
      .where(and(eq(memoryEnd.memory, memory), eq(memoryEnd.factId, factId)));
    return;
  }
  const { until, guessed, asks } = end;
  await tx
    .insert(memoryEnd)
    .values({ memory, factId, until, guessed, asks })
    .onConflictDoUpdate({
      target: [memoryEnd.memory, memoryEnd.factId],
      set: { until, guessed, asks },
    });
}

/** Whether a fact with this last day is over on `today`; one that waits for a person is not. */
export const isOver = (end: FactEnd | undefined, today: string): boolean =>
  end !== undefined && !end.asks && end.until < today;

const over = (today: string) => and(lt(memoryEnd.until, today), eq(memoryEnd.asks, false));

/** The ended facts of every memory, for what a Bot is given and finds. */
export const endedFrom =
  (db: Reader): EndedSource =>
  async () => {
    const rows = await db
      .select({ memory: memoryEnd.memory, factId: memoryEnd.factId })
      .from(memoryEnd)
      .where(over(await companyDay(db)));
    return new Set(rows.map(({ memory, factId }) => endKey(memory, factId)));
  };

/** The ids of one memory's ended facts, the latest to end first. */
export async function endedIn(db: Reader, memory: string, limit: number): Promise<string[]> {
  const rows = await db
    .select({ factId: memoryEnd.factId })
    .from(memoryEnd)
    .where(and(eq(memoryEnd.memory, memory), over(await companyDay(db))))
    .orderBy(desc(memoryEnd.until))
    .limit(limit);
  return rows.map(({ factId }) => factId);
}

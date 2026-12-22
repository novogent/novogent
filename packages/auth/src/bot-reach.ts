import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { botReach } from "@novogent/db/schema/access";
import { eq } from "drizzle-orm";

import { AccessConflict, AccessTargetNotFound, readAccess } from "./bot-access";

// What a Bot may use in the conversations people have with it (ADR-029). All of it is on until an
// owner turns a part off; the Bot's Hermes is told before its next turn (`company/apart.ts`).

export interface BotReach {
  /** Commands, scripts, the browser and the screen. They reach the other two as well. */
  readonly computer: boolean;
  /** The services it is signed in to. */
  readonly accounts: boolean;
  /** The company's working folder. */
  readonly files: boolean;
}
export const FULL_REACH: BotReach = { computer: true, accounts: true, files: true };

/** The audit subject of a change to what a Bot may use in conversations. */
export const BOT_REACH = "botReach";

type Reader = Pick<Database, "select">;

const sameReach = (a: BotReach, b: BotReach) =>
  a.computer === b.computer && a.accounts === b.accounts && a.files === b.files;

/** What an owner set for the Bot; null while nobody ever did. */
export async function readSetReach(db: Reader, botId: string): Promise<BotReach | null> {
  const [row] = await db
    .select({ computer: botReach.computer, accounts: botReach.accounts, files: botReach.files })
    .from(botReach)
    .where(eq(botReach.botId, botId))
    .limit(1);
  return row ?? null;
}

export const readReach = async (db: Reader, botId: string): Promise<BotReach> =>
  (await readSetReach(db, botId)) ?? FULL_REACH;

/** Every active Bot an owner turned something off for. */
export async function readLimits(db: Database): Promise<{ botId: string; reach: BotReach }[]> {
  const known = await readAccess(db, null);
  const rows = await db.select().from(botReach).orderBy(botReach.botId);
  return rows
    .map(({ botId, computer, accounts, files }) => ({
      botId,
      reach: { computer, accounts, files },
    }))
    .filter(({ botId, reach }) => known.has(botId) && !sameReach(reach, FULL_REACH));
}

/**
 * Writes what a Bot may use in conversations and its audit entry, inside the caller's transaction.
 * The computer is off whenever one of the others is, because a command reaches both. `expected` is
 * what the caller saw. Returns the entry's id, or null when nothing changed.
 */
export async function writeReachIn(
  tx: Tx,
  actor: Actor,
  botId: string,
  wanted: BotReach,
  {
    expected,
    undoes = null,
    now = Date.now(),
  }: { expected?: BotReach; undoes?: string | null; now?: number } = {},
): Promise<string | null> {
  if (!(await readAccess(tx, null)).has(botId)) throw new AccessTargetNotFound();
  const before = await readReach(tx, botId);
  if (expected && !sameReach(expected, before)) throw new AccessConflict();
  const { accounts, files } = wanted;
  const after = { computer: wanted.computer && accounts && files, accounts, files };
  if (sameReach(before, after)) return null;
  const at = await entryMoment(tx, now);
  // The row stays when everything is on again: Hermes still has to be told.
  await tx
    .insert(botReach)
    .values({ botId, ...after })
    .onConflictDoUpdate({ target: botReach.botId, set: after });
  return recordChange(tx, {
    actor,
    at,
    subject: BOT_REACH,
    subjectId: botId,
    before,
    after,
    undoes,
  });
}

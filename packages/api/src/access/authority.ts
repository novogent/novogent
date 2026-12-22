import type { Database } from "@novogent/db";
import type { Tx } from "@novogent/db/audit";
import { workAuthority } from "@novogent/db/schema/access";
import { eq } from "drizzle-orm";

import type { Context } from "../context";

// Whose rights work runs with when nobody is there: a routine's run and a card's worker act for the
// person who last set what they do, as that person's access stands when they act (ADR-029).

/** The work a turn can run for, and Novogent's own reviews, which its server schedules on one Bot. */
export type Work =
  | { kind: "card"; cardId: string }
  | { kind: "routine"; botId: string; routineId: string }
  | { kind: "reviews"; botId: string };

function keyOf(work: Work): string {
  switch (work.kind) {
    case "card":
      return `card:${work.cardId}`;
    case "routine":
      return `routine:${work.botId}/${work.routineId}`;
    case "reviews":
      return `reviews:${work.botId}`;
  }
}

/** The work a stored key names; null for a key this version does not write. */
export function workOfKey(key: string): Work | null {
  const [kind, ...rest] = key.split(":");
  const id = rest.join(":");
  if (kind === "card") return { kind, cardId: id };
  if (kind === "reviews") return { kind, botId: id };
  const slash = id.indexOf("/");
  return kind === "routine" && slash > 0
    ? { kind, botId: id.slice(0, slash), routineId: id.slice(slash + 1) }
    : null;
}

/**
 * The account a call acts for: the signed-in person, the person who started the Bot's turn, or the
 * one its routine or card runs for. Null when nobody stands behind it.
 */
export const askerOf = ({ session, bot }: Pick<Context, "session" | "bot">): string | null =>
  bot ? (bot.person?.id ?? bot.work?.userId ?? null) : (session?.user.id ?? null);

/** Records who `work` runs for from now on; null keeps that nobody stands behind it. */
export async function recordAuthority(
  db: Database | Tx,
  work: Work,
  userId: string | null,
): Promise<void> {
  await db
    .insert(workAuthority)
    .values({ work: keyOf(work), userId })
    .onConflictDoUpdate({ target: workAuthority.work, set: { userId, updatedAt: new Date() } });
}

/** Records who new `work` runs for, and leaves work that is already on record to its person. */
export async function recordNewAuthority(
  db: Database | Tx,
  work: Work,
  userId: string | null,
): Promise<void> {
  await db
    .insert(workAuthority)
    .values({ work: keyOf(work), userId })
    .onConflictDoNothing();
}

export async function forgetAuthority(db: Database | Tx, work: Work): Promise<void> {
  await db.delete(workAuthority).where(eq(workAuthority.work, keyOf(work)));
}

/** Who `work` runs for: an account, null for nobody, undefined when it was never recorded. */
export async function authorityOf(db: Database, work: Work): Promise<string | null | undefined> {
  const [row] = await db
    .select({ userId: workAuthority.userId })
    .from(workAuthority)
    .where(eq(workAuthority.work, keyOf(work)));
  return row?.userId;
}

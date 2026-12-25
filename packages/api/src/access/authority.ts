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
  | { kind: "reviews"; botId: string }
  /** What the server asks of the Bot that keeps a dataset. */
  | { kind: "data"; id: string };

function keyOf(work: Work): string {
  switch (work.kind) {
    case "card":
      return `card:${work.cardId}`;
    case "routine":
      return `routine:${work.botId}/${work.routineId}`;
    case "reviews":
      return `reviews:${work.botId}`;
    case "data":
      return `data:${work.id}`;
  }
}

/** The work a stored key names; null for a key this version does not write. */
export function workOfKey(key: string): Work | null {
  const [kind, ...rest] = key.split(":");
  const id = rest.join(":");
  if (kind === "card") return { kind, cardId: id };
  if (kind === "reviews") return { kind, botId: id };
  if (kind === "data") return { kind, id };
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

/**
 * Whose rights new work runs with: an account's, or, `outside`, what that account was given by name
 * without `manage`, because somebody outside may have written the words that started it.
 */
export type Asker = string | { userId: string; outside: true } | null;

/**
 * The standing a call hands on to the work it starts, so that outside words never lose their mark.
 * Several people's words stand in a shared conversation, so what it starts counts as outside work.
 */
export function standingOf(context: Pick<Context, "session" | "bot">): Asker {
  const userId = askerOf(context);
  const { person, work } = context.bot ?? {};
  return userId && !person && (work?.outside || work?.shared) ? { userId, outside: true } : userId;
}

/** The Bots behind a call: the one that makes it and those it acts for; none for a person's own. */
export const botsBehind = ({ bot }: Pick<Context, "bot">): readonly string[] =>
  bot ? [bot.profile, ...(bot.line ?? [])] : [];

export const askerId = (asker: Asker): string | null =>
  typeof asker === "string" ? asker : (asker?.userId ?? null);

const standing = (asker: Asker) => ({
  userId: askerId(asker),
  outside: asker !== null && typeof asker === "object",
});

/** Records who `work` runs for from now on; null keeps that nobody stands behind it. */
export async function recordAuthority(db: Database | Tx, work: Work, asker: Asker): Promise<void> {
  await db
    .insert(workAuthority)
    .values({ work: keyOf(work), ...standing(asker) })
    .onConflictDoUpdate({
      target: workAuthority.work,
      set: { ...standing(asker), updatedAt: new Date() },
    });
}

/** Records who new `work` runs for, and leaves work that is already on record to its person. */
export async function recordNewAuthority(
  db: Database | Tx,
  work: Work,
  asker: Asker,
): Promise<void> {
  await db
    .insert(workAuthority)
    .values({ work: keyOf(work), ...standing(asker) })
    .onConflictDoNothing();
}

export async function forgetAuthority(db: Database | Tx, work: Work): Promise<void> {
  await db.delete(workAuthority).where(eq(workAuthority.work, keyOf(work)));
}

/** Whose rights `work` runs with, its mark included; undefined when it was never recorded. */
export async function standingBehind(db: Database, work: Work): Promise<Asker | undefined> {
  const [row] = await db
    .select({ userId: workAuthority.userId, outside: workAuthority.outside })
    .from(workAuthority)
    .where(eq(workAuthority.work, keyOf(work)));
  if (!row) return undefined;
  return row.userId && row.outside ? { userId: row.userId, outside: true } : row.userId;
}

/** Who `work` runs for: an account, null for nobody, undefined when it was never recorded. */
export async function authorityOf(db: Database, work: Work): Promise<string | null | undefined> {
  const found = await standingBehind(db, work);
  return found === undefined ? undefined : askerId(found);
}

/** `userId` behind a card that goes on with its earlier words, which keep the mark they had. */
export async function keepingMark(db: Database, work: Work, userId: string | null): Promise<Asker> {
  const before = await standingBehind(db, work);
  return userId && before && typeof before === "object" ? { userId, outside: true } : userId;
}

import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { appAskLimit, appAskUsage } from "@novogent/db/schema/apps";
import type { memoryModel } from "@novogent/hermes";
import { and, eq, gte, ne, or } from "drizzle-orm";

import { addedUsage, localDay, meteredUsageRow, type MeteredUsageRow } from "../company/usage";
import type { AppAskLimits } from "../schemas/company";

// What apps' pages spend on the model calls they ask for (ADR-028). A page runs without its Bot
// watching, so every call is counted before it runs and refused past a day's limit.

type Reader = Pick<Database, "select">;

/** The audit subject of an app's daily limits; the record is the app's name. */
export const APP_ASK_LIMITS = "appAskLimits";

/** What an app may spend a day until an owner chooses otherwise. */
export const DEFAULT_ASK_LIMITS: AppAskLimits = { personCents: 50, appCents: 500 };

/** The most calls a day, which hold where a plan includes the calls or the model has no price. */
export const ASK_CALLS = { person: 200, app: 2_000 } as const;

/**
 * The most one person's use of all apps together spends a day, so another app is no second purse.
 * An app whose own limit an owner set higher than this keeps that limit.
 */
export const ASK_PERSON_DAY = { cents: 200, calls: 800 } as const;

/** The empty service and model of a call that has not answered. */
const PENDING = { service: "", model: "" };

export async function readAskLimits(db: Reader, app: string): Promise<AppAskLimits> {
  const [row] = await db.select().from(appAskLimit).where(eq(appAskLimit.app, app)).limit(1);
  return row ? { personCents: row.personCents, appCents: row.appCents } : DEFAULT_ASK_LIMITS;
}

/** Writes an app's limits with their audit entry inside `tx`; the entry, or null when unchanged. */
export async function writeAskLimitsIn(
  tx: Tx,
  actor: Actor,
  app: string,
  { personCents, appCents }: AppAskLimits,
  { undoes = null, now }: { undoes?: string | null; now?: number } = {},
): Promise<string | null> {
  const before = await readAskLimits(tx, app);
  if (before.personCents === personCents && before.appCents === appCents) return null;
  const after = { personCents, appCents };
  await tx
    .insert(appAskLimit)
    .values({ app, ...after })
    .onConflictDoUpdate({ target: appAskLimit.app, set: after });
  return recordChange(tx, {
    actor,
    at: await entryMoment(tx, now),
    subject: APP_ASK_LIMITS,
    subjectId: app,
    before,
    after,
    undoes,
  });
}

/**
 * What the app spent today, whoever used it, one person's part of it, and what that person spent in
 * every app together.
 */
export async function askedToday(db: Reader, app: string, userId: string | null, now: number) {
  const rows = await db
    .select()
    .from(appAskUsage)
    .where(
      and(
        eq(appAskUsage.day, localDay(now, 0)),
        userId === null
          ? eq(appAskUsage.app, app)
          : or(eq(appAskUsage.app, app), eq(appAskUsage.userId, userId)),
      ),
    );
  const sum = (counts: (row: (typeof rows)[number]) => boolean) => {
    const counted = rows.filter(counts);
    return {
      calls: counted.reduce((total, row) => total + row.calls, 0),
      cost: counted.reduce((total, row) => total + row.cost, 0),
    };
  };
  return {
    all: sum((row) => row.app === app),
    person: sum((row) => row.app === app && row.userId === userId),
    everywhere: sum((row) => row.userId === userId && !OWN_READING.has(row.app)),
  };
}

/**
 * Model calls outside an app that count among those of apps: under a name no app can have, because
 * of its space. They count for the company's budget and take nothing from a day's limits, since a
 * person starts each one and it reads a bounded text: 30 conversations of sent mail, or one call.
 */
export const SENT_MAIL = "sent mail";
export const MEETING_NOTES = "meeting notes";
const OWN_READING: ReadonlySet<string> = new Set([SENT_MAIL, MEETING_NOTES]);

/** Counts one such call; `app` says for what. */
export function countOwnReading(
  db: Database,
  app: typeof SENT_MAIL | typeof MEETING_NOTES,
  { userId, bot }: { userId: string; bot: string },
  { service, model, usage }: { service: string; model: string; usage: memoryModel.ModelCallUsage },
  now = Date.now(),
): Promise<void> {
  return db.transaction((tx) =>
    add(tx, {
      app,
      userId,
      bot,
      service,
      model,
      inputTokens: usage.input_tokens,
      outputTokens: usage.output_tokens,
      cacheReadTokens: usage.cache_read_tokens,
      reasoningTokens: usage.reasoning_tokens,
      cost: usage.cost_usd ?? 0,
      day: localDay(now, 0),
      calls: 1,
    }),
  );
}

export interface Asking {
  app: string;
  userId: string;
  bot: string;
}

/**
 * Counts a call before it runs, or answers whose day is used up. The count stays when the call
 * fails, so a page that fails in a loop stops too.
 */
export function countAsk(
  db: Database,
  asking: Asking,
  now = Date.now(),
): Promise<"person" | "everywhere" | "app" | null> {
  return db.transaction(
    async (tx) => {
      const [limits, today] = await Promise.all([
        readAskLimits(tx, asking.app),
        askedToday(tx, asking.app, asking.userId, now),
      ]);
      const over = (spent: { calls: number; cost: number }, limitCents: number, calls: number) =>
        spent.calls >= calls || spent.cost * 100 >= limitCents;
      if (over(today.person, limits.personCents, ASK_CALLS.person)) return "person";
      const day = Math.max(ASK_PERSON_DAY.cents, limits.personCents);
      if (over(today.everywhere, day, ASK_PERSON_DAY.calls)) return "everywhere";
      if (over(today.all, limits.appCents, ASK_CALLS.app)) return "app";
      await add(tx, { ...asking, ...PENDING, day: localDay(now, 0), calls: 1 });
      return null;
    },
    { behavior: "immediate" },
  );
}

/** Moves a counted call to the model that answered it, with what it used. */
export function settleAsk(
  db: Database,
  asking: Asking,
  used: Omit<typeof appAskUsage.$inferInsert, "day" | "app" | "userId" | "bot" | "calls">,
  /** When the call was counted: one that answers after midnight belongs to the day it began. */
  countedAt: number,
): Promise<void> {
  const day = localDay(countedAt, 0);
  return db.transaction(
    async (tx) => {
      await add(tx, { ...asking, ...PENDING, day, calls: -1 });
      await add(tx, { ...asking, ...used, day, calls: 1 });
    },
    { behavior: "immediate" },
  );
}

async function add(tx: Tx, row: typeof appAskUsage.$inferInsert): Promise<void> {
  await tx
    .insert(appAskUsage)
    .values(row)
    .onConflictDoUpdate({
      target: [
        appAskUsage.day,
        appAskUsage.app,
        appAskUsage.userId,
        appAskUsage.bot,
        appAskUsage.service,
        appAskUsage.model,
      ],
      set: addedUsage(appAskUsage, row),
    });
}

/** What the answered calls of every app used over the last `days`, per day, service and model. */
export async function appUsageOver(
  db: Reader,
  days: number,
  now = Date.now(),
): Promise<MeteredUsageRow[]> {
  const rows = await db
    .select()
    .from(appAskUsage)
    .where(and(gte(appAskUsage.day, localDay(now, days - 1)), ne(appAskUsage.service, "")));
  return rows.map(meteredUsageRow);
}

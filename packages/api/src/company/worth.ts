import type { Database } from "@novogent/db";
import { routineWatch } from "@novogent/db/schema/waiting";
import { workUsage } from "@novogent/db/schema/work-usage";
import { routineOpening, routineWorth, worthLeft } from "@novogent/db/schema/worth";
import { and, countDistinct, eq, gte, lt, max, min, ne } from "drizzle-orm";
import type { z } from "zod";

import type { Routine } from "../schemas/routines";
import {
  WORTH_DAYS,
  WORTH_QUIET_RUNS,
  type RoutineWorth,
  type setRoutineWorthSchema,
  type WorthItem,
} from "../schemas/worth";
import { reviewOf } from "./reports";
import { sumOf } from "./work-cost";

// Work that costs and nobody uses (ADR-024). Runs and costs come from the records of Hermes's
// sessions; that a result was opened is Novogent's own fact and never says by whom.

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
const SPAN_MS = WORTH_DAYS * DAY_MS;
const KEEP_OPENINGS_MS = 3 * SPAN_MS;
/** Failures in a row that are worth a look, and runs a judgment about unread results needs. */
const FAILURES = 3;
const UNREAD_RUNS = 3;
/** Until this passes, nobody can know that a result went unopened: nothing was recorded before. */
const RECORDED = "openings";
/** Reading the Bot's chat, where its results land, counts for each of its routines. */
const IN_CHAT = "";

const key = (botId: string, routineId: string) => `${botId}\n${routineId}`;
const routineItem = (botId: string, routineId: string) => `routine:${botId}:${routineId}`;

/** Starts the record of opened results, once in the life of a database: the first reader does. */
export async function beginOpenings(db: Database, now = Date.now()): Promise<void> {
  await db
    .insert(worthLeft)
    .values({ id: RECORDED, until: new Date(now + SPAN_MS) })
    .onConflictDoNothing();
}

/** Somebody opened a run's result, or read the chat the Bot's results land in (no `run`). */
export async function noteOpening(
  db: Database,
  botId: string,
  run: { routineId: string; runId: string } | null,
  now = Date.now(),
): Promise<void> {
  const row = { botId, routineId: run?.routineId ?? IN_CHAT, runId: run?.runId ?? IN_CHAT };
  await db
    .insert(routineOpening)
    .values({ ...row, at: new Date(now) })
    .onConflictDoUpdate({
      target: [routineOpening.botId, routineOpening.routineId, routineOpening.runId],
      set: { at: new Date(now) },
    });
  if (run)
    await db.delete(routineOpening).where(lt(routineOpening.at, new Date(now - KEEP_OPENINGS_MS)));
}

export async function worthOf(
  db: Database,
  botId: string,
  routineId: string,
  now = Date.now(),
): Promise<RoutineWorth> {
  const [[said], [opened]] = await Promise.all([
    db
      .select()
      .from(routineWorth)
      .where(and(eq(routineWorth.botId, botId), eq(routineWorth.routineId, routineId))),
    db
      .select({ runs: countDistinct(routineOpening.runId) })
      .from(routineOpening)
      .where(
        and(
          eq(routineOpening.botId, botId),
          eq(routineOpening.routineId, routineId),
          gte(routineOpening.at, new Date(now - SPAN_MS)),
        ),
      ),
  ]);
  return {
    needed: said?.needed ?? false,
    byHandMinutes: said?.byHandMinutes ?? null,
    opened: opened?.runs ?? 0,
  };
}

export async function setWorth(
  db: Database,
  { botId, routineId, needed, byHandMinutes }: z.output<typeof setRoutineWorthSchema>,
): Promise<void> {
  const set = {
    ...(needed === undefined ? {} : { needed }),
    ...(byHandMinutes === undefined ? {} : { byHandMinutes }),
  };
  if (Object.keys(set).length === 0) return;
  await db
    .insert(routineWorth)
    .values({ botId, routineId, ...set })
    .onConflictDoUpdate({ target: [routineWorth.botId, routineWorth.routineId], set });
}

/** Drops what was kept about a deleted routine. */
export async function forgetWorth(db: Database, botId: string, routineId: string): Promise<void> {
  await db
    .delete(routineWorth)
    .where(and(eq(routineWorth.botId, botId), eq(routineWorth.routineId, routineId)));
  await db
    .delete(routineOpening)
    .where(and(eq(routineOpening.botId, botId), eq(routineOpening.routineId, routineId)));
  await db.delete(worthLeft).where(eq(worthLeft.id, routineItem(botId, routineId)));
}

/** Leaves a finding alone for {@link WORTH_DAYS} days, or brings it back. */
export async function leaveWorth(
  db: Database,
  { id, leave }: { id: string; leave: boolean },
  now = Date.now(),
): Promise<void> {
  if (id === RECORDED) return;
  if (!leave) {
    await db.delete(worthLeft).where(eq(worthLeft.id, id));
    return;
  }
  const until = new Date(now + SPAN_MS);
  await db
    .insert(worthLeft)
    .values({ id, until })
    .onConflictDoUpdate({ target: worthLeft.id, set: { until } });
}

/**
 * What costs and nobody seems to use, the costliest first. `routines` are those of the Bots within
 * reach; nothing is said of any other. A routine marked as needed, one of Novogent's reviews and
 * one that no longer runs never appear, and a result that goes to a messaging app or to another Bot
 * is never called unread, because Novogent cannot know.
 */
export async function worthALook(
  db: Database,
  { routines, reviewBot }: { routines: readonly Routine[]; reviewBot: string | null },
  now = Date.now(),
): Promise<WorthItem[]> {
  const since = new Date(now - SPAN_MS);
  const [used, first, watches, said, openings, left] = await Promise.all([
    db
      .select()
      .from(workUsage)
      .where(gte(workUsage.startedAt, new Date(now - 4 * SPAN_MS))),
    db
      .select({
        botId: workUsage.botId,
        kind: workUsage.kind,
        workId: workUsage.workId,
        at: min(workUsage.startedAt),
        active: max(workUsage.activeAt),
      })
      .from(workUsage)
      .where(ne(workUsage.kind, "other"))
      .groupBy(workUsage.botId, workUsage.kind, workUsage.workId),
    db.select().from(routineWatch),
    db.select().from(routineWorth),
    db.select().from(routineOpening).where(gte(routineOpening.at, since)),
    db.select().from(worthLeft),
  ]);
  const away = new Set(left.filter(({ until }) => until.getTime() > now).map(({ id }) => id));
  if (!left.some(({ id }) => id === RECORDED)) {
    await beginOpenings(db, now);
    away.add(RECORDED);
  }
  const watched = new Map(watches.map((row) => [key(row.botId, row.routineId), row]));
  const needed = new Set(
    said.filter((row) => row.needed).map((row) => key(row.botId, row.routineId)),
  );
  const opened = new Set(openings.map((row) => key(row.botId, row.routineId)));
  const begun = new Map(
    first
      .filter(({ kind }) => kind === "routine")
      .map((row) => [key(row.botId, row.workId), row.at?.getTime() ?? now]),
  );
  const runsOf = (botId: string, routineId: string, from: Date) =>
    used.filter(
      (row) =>
        row.kind === "routine" &&
        row.botId === botId &&
        row.workId === routineId &&
        row.startedAt >= from,
    );

  const found: WorthItem[] = [];
  const running = routines.filter(
    ({ status, schedule }) => status === "on" && schedule.kind !== "once",
  );
  for (const routine of running) {
    const { botId, id, name } = routine;
    const at = key(botId, id);
    if (needed.has(at) || reviewOf({ prompt: routine.instruction })) continue;
    const watch = watched.get(at);
    const item = (kind: WorthItem["kind"], count: number, from: Date) => {
      const cost = sumOf(runsOf(botId, id, from));
      if (cost.calls === 0) return;
      const about = { id: routineItem(botId, id), kind, botId, routine: { id, name } };
      found.push({ ...about, count, cost, pauses: [id] });
    };
    if (watch && watch.failures >= FAILURES && watch.firstAt)
      // Its first failure is noted as the run ends, so the run began before that.
      item("failing", watch.failures, new Date(watch.firstAt.getTime() - HOUR_MS));
    else if (watch && watch.quiet >= WORTH_QUIET_RUNS && watch.quietSince)
      item("quiet", watch.quiet, watch.quietSince);
    else {
      const elsewhere = routine.reportsTo !== null || routine.delivery.channels.length > 0;
      const read = opened.has(at) || opened.has(key(botId, IN_CHAT));
      const runs = new Set(runsOf(botId, id, since).map(({ root }) => root)).size;
      const old = (begun.get(at) ?? now) < since.getTime();
      // Runs that found nothing leave nothing to open.
      const spoke = (watch?.quiet ?? 0) < runs;
      if (!away.has(RECORDED) && !elsewhere && !read && old && spoke && runs >= UNREAD_RUNS)
        item("unopened", runs, since);
    }
  }

  const bots = new Set(used.filter((row) => row.startedAt >= since).map(({ botId }) => botId));
  for (const botId of bots) {
    const works = first.filter((row) => row.botId === botId);
    const old = works.some((row) => row.at !== null && row.at < since);
    // A chat, a group or a card in the period: somebody works with the Bot.
    const wanted = works.some(
      (row) => row.kind !== "routine" && row.active !== null && row.active >= since,
    );
    const read = openings.some((row) => row.botId === botId);
    const own = running.filter((routine) => routine.botId === botId);
    const kept = own.some((routine) => needed.has(key(botId, routine.id)));
    if (!old || wanted || read || kept || own.length === 0 || botId === reviewBot) continue;
    const cost = sumOf(used.filter((row) => row.botId === botId && row.startedAt >= since));
    if (cost.calls === 0) continue;
    const pauses = own.map(({ id }) => id);
    found.push({
      id: `bot:${botId}`,
      kind: "unusedBot",
      botId,
      routine: null,
      count: 0,
      cost,
      pauses,
    });
  }

  // A Bot nobody uses says it for its routines whose results nobody opened.
  const unused = new Set(found.flatMap(({ kind, botId }) => (kind === "unusedBot" ? [botId] : [])));
  const tokens = ({ cost }: WorthItem) => cost.tokens.input + cost.tokens.output;
  return found
    .filter(({ id, kind, botId }) => !away.has(id) && !(kind === "unopened" && unused.has(botId)))
    .toSorted((a, b) => b.cost.cost - a.cost.cost || tokens(b) - tokens(a));
}

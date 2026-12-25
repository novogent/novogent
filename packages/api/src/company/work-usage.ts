import type { Database } from "@novogent/db";
import { workUsage as record } from "@novogent/db/schema/work-usage";
import { workUsage } from "@novogent/hermes";
import { lt, max } from "drizzle-orm";

import type { CompanySource } from "./installations";
import { measurements } from "./usage";

// The record of what each Hermes session of a Bot used and for which work (ADR-024). Hermes's
// counters only grow, so a session active since the last reading is read whole and replaces its row.

const DAY_MS = 86_400_000;
/** A card or a project shows its whole cost, so rows outlive the 90 days the usage page covers. */
const KEEP_MS = 400 * DAY_MS;
/** Read again before the newest known activity: Hermes books a turn's last calls after its reply. */
const OVERLAP_MS = 60 * 60_000;
/** Pages opened together share one reading. */
const FRESH_MS = 10_000;

type SessionWork = workUsage.SessionWork;

/** Every session active since `since`, newest activity first; one read twice keeps its first row. */
async function everyPage(
  read: (query: workUsage.WorkPageQuery) => Promise<workUsage.WorkPage>,
  since: number,
): Promise<SessionWork[]> {
  const found = new Map<string, SessionWork>();
  for (let offset = 0; ; offset += workUsage.WORK_PAGE) {
    const { sessions, more } = await read({ since, offset });
    for (const session of sessions)
      if (!found.has(session.sessionId)) found.set(session.sessionId, session);
    if (!more) return [...found.values()];
  }
}

async function keep(db: Database, botId: string, sessions: readonly SessionWork[]): Promise<void> {
  const rows = sessions.map(({ startedAt, endedAt, activeAt, ...rest }) => ({
    ...rest,
    botId,
    startedAt: new Date(startedAt),
    endedAt: endedAt === null ? null : new Date(endedAt),
    activeAt: new Date(activeAt),
  }));
  // One transaction, so the newest activity on record never stands past a session left out.
  await db.transaction(
    async (tx) => {
      for (const row of rows) {
        const { botId: _bot, sessionId: _session, ...set } = row;
        await tx
          .insert(record)
          .values(row)
          .onConflictDoUpdate({ target: [record.botId, record.sessionId], set });
      }
    },
    { behavior: "immediate" },
  );
}

async function refresh(context: CompanySource, botId: string | undefined, now: number) {
  const { db } = context;
  const newest = new Map(
    (
      await db
        .select({ botId: record.botId, at: max(record.activeAt) })
        .from(record)
        .groupBy(record.botId)
    ).map((row) => [row.botId, row.at?.getTime() ?? 0]),
  );
  const read = await measurements(
    context,
    (home, bot) => {
      const known = newest.get(bot.botId);
      const since = Math.max(0, known ? Math.min(known, now) - OVERLAP_MS : now - KEEP_MS);
      return everyPage(
        (query) =>
          "work" in home
            ? home.work(bot, query)
            : workUsage.readWorkPage(home, bot.profile.name, query),
        since,
      );
    },
    botId,
  );
  // A Bot out of reach keeps what is known of it.
  for (const [id, sessions] of read) if (sessions?.length) await keep(db, id, sessions);
  await db.delete(record).where(lt(record.startedAt, new Date(now - KEEP_MS)));
}

interface Reading {
  at: number;
  running: boolean;
  done: Promise<void>;
}
const readings = new WeakMap<Database, Map<string, Reading>>();

/**
 * Brings the record up to date with Hermes, for one Bot or for all. A home that cannot be read
 * leaves the record as it stands; whoever reads it says which Bots are missing. A reading younger
 * than `fresh`, or still going, stands for this one.
 */
export function refreshWorkUsage(
  context: CompanySource,
  botId?: string,
  { now = Date.now(), fresh = FRESH_MS }: { now?: number; fresh?: number } = {},
): Promise<void> {
  const held = readings.get(context.db) ?? new Map<string, Reading>();
  readings.set(context.db, held);
  for (const key of ["", ...(botId ? [botId] : [])]) {
    const last = held.get(key);
    if (last && (last.running || Math.abs(now - last.at) < fresh)) return last.done;
  }
  const reading: Reading = { at: now, running: true, done: Promise.resolve() };
  reading.done = refresh(context, botId, now)
    .catch(() => undefined)
    .finally(() => {
      reading.running = false;
    });
  held.set(botId ?? "", reading);
  return reading.done;
}

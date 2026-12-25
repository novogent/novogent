import type { Database } from "@novogent/db";
import { session } from "@novogent/db/schema/auth";
import { routineRhythm } from "@novogent/db/schema/routines";
import { workUsage } from "@novogent/db/schema/work-usage";
import { routineOpening, routineWorth } from "@novogent/db/schema/worth";
import { and, eq, inArray, max } from "drizzle-orm";

import type { Routine } from "../schemas/routines";

// Reports nobody reads come less often (ADR-024). It goes by what is kept anyway: that a result was
// opened or a Bot's chat was read, never by whom. What Novogent cannot see is left alone.

const DAY_MS = 86_400_000;
/** Reading the Bot's chat, where its results land, counts for each of its routines. */
export const IN_CHAT = "";
/** Results nobody read before a routine slows, and how old the oldest of them has to be. */
const UNREAD_RESULTS = 3;
const OLDEST_MS = DAY_MS;
/** Every second time at first, and every fourth after two that nobody missed. */
const FIRST_GAPS = 2;
/** After this long without a reading a slowed routine pauses. */
const PAUSE_MS = 7 * DAY_MS;
/** The standard brief pauses once nobody used the workspace for this long. */
export const AWAY_MS = 14 * DAY_MS;

export type RhythmRow = typeof routineRhythm.$inferSelect;

export const rhythmAt = ({ botId, id }: Pick<Routine, "botId" | "id">) =>
  and(eq(routineRhythm.botId, botId), eq(routineRhythm.routineId, id));

/** Hermes's and Novogent's tools that only read. Any other tool counts as work somebody may need. */
const READS = new Set(
  (
    "web_search web_extract x_search session_search skill_view skills_list vision_analyze " +
    "video_analyze video_read read_file search_files todo todo_list tool_search tool_describe " +
    "kanban_show kanban_list kanban_attachments memory_search memory_ask memory_sessions " +
    "memory_read_session find_precedent find_novogent_action"
  ).split(" "),
);
const LOOKS = /^(?:get|list|search|find|read|fetch|view|show|count|lookup|query)(?:$|[^a-z])/;
/** What tells that it does more than look: "get_or_create", "find_replace". */
const DOES =
  /_(?:and|or)_|_(?:replace|delete|remove|update|insert|append|upsert|rename)(?:$|[^a-z])/;

/** Whether a call only looked something up, by its tool's name and, for an action here, its own. */
export function onlyReads({ tool, summary }: { tool: string; summary: string }): boolean {
  if (READS.has(tool)) return true;
  const name =
    tool === "run_novogent_action"
      ? /^action: [\w-]+\.(\w+)(?:;|$)/.exec(summary)?.[1]
      : /^mcp__.+?__(.+)$/.exec(tool)?.[1];
  if (!name) return false;
  const words = name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
  return LOOKS.test(words) && !DOES.test(words);
}

/**
 * Whether the run only brought a text to read. One that changed or sent something is needed whether
 * or not it is read, and so is one whose calls are not on record.
 */
export const onlyReported = (
  run: { usedTools: boolean | null },
  calls: readonly { tool: string; summary: string }[],
): boolean => (calls.length === 0 ? run.usedTools === false : calls.every(onlyReads));

/** Whether a routine may slow at all: a person is its only reader, and Novogent sees them read. */
export const maySlow = (routine: Routine, fed: ReadonlySet<string>): boolean =>
  routine.schedule.kind !== "once" &&
  routine.review === null &&
  // It watches for something, so its silence and its times both mean something.
  routine.check === null &&
  routine.watch === null &&
  !routine.startsWhen &&
  !routine.onlyAfterChanges &&
  // Another Bot, a group or a messaging app reads it.
  routine.reportsTo === null &&
  !routine.group &&
  routine.delivery.channels.length === 0 &&
  !fed.has(`${routine.botId}\n${routine.id}`);

type Count = Pick<RhythmRow, "unread" | "since" | "skipped" | "toSkip">;

const gap = (skipped: number) => (skipped < FIRST_GAPS ? 1 : 3);

/** How many times are left out after another result nobody read. */
export function timesToLeaveOut({ unread, since, skipped }: Count, now: number): number {
  const old = since !== null && now - since.getTime() >= OLDEST_MS;
  return unread >= UNREAD_RESULTS && old ? gap(skipped) : 0;
}

/** Whether nobody came back for a week, although it already ran less often. */
export const isLeft = ({ since, skipped }: Count, now: number): boolean =>
  since !== null && skipped >= FIRST_GAPS && now - since.getTime() >= PAUSE_MS;

/** Whether a time was left out since the last run, which a catch-up run has to cover. */
export const leftOut = ({ skipped, toSkip }: Count): boolean =>
  skipped > 0 && toSkip < gap(skipped - 1);

/** Starts the count over: somebody read it, or a person wants it as before. */
export async function startOver(
  db: Database,
  routine: Pick<Routine, "botId" | "id">,
): Promise<void> {
  await db
    .update(routineRhythm)
    .set({ unread: 0, since: null, toSkip: 0, skipped: 0 })
    .where(rhythmAt(routine));
}

export interface Readings {
  needed: ReadonlySet<string>;
  /** The newest reading of a routine's results or of its Bot's chat; 0 when there is none. */
  last(routine: Pick<Routine, "botId" | "id">): number;
  /** When somebody last used the workspace; null when nothing tells. */
  used: number | null;
}

/** What is on record about reading and use, once for all routines. */
export async function readReadings(db: Database): Promise<Readings> {
  const [openings, said, [work], [signedIn]] = await Promise.all([
    db
      .select({
        botId: routineOpening.botId,
        routineId: routineOpening.routineId,
        at: max(routineOpening.at),
      })
      .from(routineOpening)
      .groupBy(routineOpening.botId, routineOpening.routineId),
    db.select().from(routineWorth).where(eq(routineWorth.needed, true)),
    db
      .select({ at: max(workUsage.activeAt) })
      .from(workUsage)
      .where(inArray(workUsage.kind, ["chat", "topic", "group"])),
    // A signed-in app renews its session at most once a day while somebody uses it.
    db.select({ at: max(session.updatedAt) }).from(session),
  ]);
  const read = new Map(
    openings.map(({ botId, routineId, at }) => [`${botId}\n${routineId}`, at?.getTime() ?? 0]),
  );
  const used = Math.max(work?.at?.getTime() ?? 0, signedIn?.at?.getTime() ?? 0, ...read.values());
  return {
    needed: new Set(said.map(({ botId, routineId }) => `${botId}\n${routineId}`)),
    last: ({ botId, id }) =>
      Math.max(read.get(`${botId}\n${id}`) ?? 0, read.get(`${botId}\n${IN_CHAT}`) ?? 0),
    used: used || null,
  };
}

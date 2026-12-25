import type { Database } from "@novogent/db";
import { groupHold } from "@novogent/db/schema/shared";
import { company, groups, type HermesHub } from "@novogent/hermes";
import { and, asc, eq, inArray, lt, ne } from "drizzle-orm";
import { z } from "zod";

import type { GroupHold } from "../schemas/groups";
import { addLine } from "./group-lines";

// What keeps one Bot out of its turns in a group. Hermes stops a whole room and nothing smaller, so
// the holds stand in `novogent/group-holds.json` under the Hermes root, where Novogent's plugin
// (`hermes-plugin/group.py`) ends a held member's turn before a model is asked, as a pass.

/** A stop or a skip is for one turn; one that met none by then no longer waits for it. */
const ONE_TURN_MS = 60 * 60 * 1000;

const ofOneTurn = inArray(groupHold.kind, ["stop", "skip"]);

export interface Held {
  botId: string;
  hold: GroupHold;
  by: string;
}

/** Who holds back whom in a group now. */
export async function readHolds(db: Database, conversation: string): Promise<Held[]> {
  await dropOld(db);
  const rows = await db
    .select({ botId: groupHold.botId, hold: groupHold.kind, by: groupHold.name })
    .from(groupHold)
    .where(eq(groupHold.conversation, conversation))
    .orderBy(asc(groupHold.at));
  return rows;
}

const dropOld = (db: Database) =>
  db.delete(groupHold).where(and(ofOneTurn, lt(groupHold.at, new Date(Date.now() - ONE_TURN_MS))));

const writing = new WeakMap<HermesHub, Promise<void>>();

/** Writes every group's holds for the plugin as they stand, one write after the other. */
function publish(db: Database, hub: HermesHub): Promise<void> {
  const next = (writing.get(hub) ?? Promise.resolve()).then(() => write(db, hub));
  writing.set(
    hub,
    next.catch(() => undefined),
  );
  return next;
}

async function write(db: Database, hub: HermesHub): Promise<void> {
  const rows = await db.select().from(groupHold);
  const rooms: Record<string, Record<string, Partial<Record<GroupHold, number>>>> = {};
  for (const { conversation, profile, kind, at } of rows) {
    const room = (rooms[conversation] ??= {});
    // Seconds, as Python's clock counts; 0 for a hold without an end.
    (room[profile] ??= {})[kind] =
      kind === "quiet" ? 0 : Math.ceil((at.getTime() + ONE_TURN_MS) / 1000);
  }
  await company.writeCompanyFile(hub, "group-holds.json", JSON.stringify({ rooms }));
}

/** Holds a member back; false when it already is. The plugin knows it once this returns. */
export async function hold(
  db: Database,
  hub: HermesHub,
  row: typeof groupHold.$inferInsert,
): Promise<boolean> {
  const added = await db.insert(groupHold).values(row).onConflictDoNothing().returning();
  // Written also for one that stood, whose file an earlier attempt may have left behind.
  await publish(db, hub);
  return added.length > 0;
}

/** Lets a member go again; false when nothing held it so. */
export async function release(
  db: Database,
  hub: HermesHub,
  {
    conversation,
    botId,
    kind,
    after,
  }: {
    conversation: string;
    botId: string;
    kind: GroupHold;
    /** Only the hold made at this entry of the log, not one a person made since. */
    after?: number;
  },
): Promise<boolean> {
  const gone = await db
    .delete(groupHold)
    .where(
      and(
        eq(groupHold.conversation, conversation),
        eq(groupHold.botId, botId),
        eq(groupHold.kind, kind),
        after === undefined ? undefined : eq(groupHold.after, after),
      ),
    )
    .returning();
  if (gone.length > 0) await publish(db, hub);
  return gone.length > 0;
}

const memberRef = z.object({ member_id: z.string() });
const TURN_ENDS = new Set(["message.member", "turn.settled", "turn.failed", "turn.cancelled"]);
const ROUND_ENDS = new Set(["room.activity", "room.stop_requested"]);

/**
 * Ends the stops and skips the log shows as done, and says who did it in the conversation: a turn
 * that ended without a word was held back, and one that spoke first had ended by itself. `partial`
 * is what a stopped member had written. Two readers of the same entries say it once.
 */
export async function settleHolds(
  db: Database,
  hub: HermesHub,
  conversation: string,
  events: readonly groups.HermesRoomEvent[],
  botOf: (memberId: string) => string | undefined,
  partial: (botId: string) => string,
): Promise<void> {
  if (events.length === 0) return;
  const held = await db
    .select()
    .from(groupHold)
    .where(and(eq(groupHold.conversation, conversation), ne(groupHold.kind, "quiet")))
    .orderBy(asc(groupHold.at));
  for (const row of held) {
    const since = events.filter((event) => event.seq > row.after);
    const end = since.find((event) => {
      if (!TURN_ENDS.has(event.kind)) return false;
      const ref = memberRef.safeParse(event.payload);
      return ref.success && botOf(ref.data.member_id) === row.botId;
    });
    if (!end && !since.some((event) => ROUND_ENDS.has(event.kind))) continue;
    const { botId, kind } = row;
    // Before the hold goes, so whoever reads meanwhile finds one of the two.
    if (end && end.kind !== "message.member")
      await addLine(db, {
        conversation,
        id: `${kind}-${end.event_id}`,
        after: end.seq,
        kind: kind === "stop" ? "stopped" : "skipped",
        userId: row.userId,
        name: row.name,
        botId,
        ...(kind === "stop" ? { text: partial(botId) } : {}),
      });
    await release(db, hub, { conversation, botId, kind, after: row.after });
  }
}

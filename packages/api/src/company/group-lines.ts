import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { groupLine } from "@novogent/db/schema/shared";
import { BotConnection } from "@novogent/hermes";
import { and, asc, desc, eq, gt, inArray, lt } from "drizzle-orm";

import type { GroupItem } from "../schemas/groups";

// What a group's conversation holds beside Hermes's log, which takes no message that asks no Bot and
// knows no member a person held back. A line stands after the log's entry `after`, which is its `seq`.

type NewLine = typeof groupLine.$inferInsert;
type LineRow = Pick<
  typeof groupLine.$inferSelect,
  "id" | "after" | "kind" | "userId" | "name" | "botId" | "text" | "people" | "at"
> & { nameNow: string | null };

const NOTE_OF = {
  stopped: "memberStopped",
  skipped: "memberSkipped",
  quieted: "quieted",
  unquieted: "unquieted",
} as const;

const shown = {
  id: groupLine.id,
  after: groupLine.after,
  kind: groupLine.kind,
  userId: groupLine.userId,
  name: groupLine.name,
  botId: groupLine.botId,
  text: groupLine.text,
  people: groupLine.people,
  at: groupLine.at,
  nameNow: user.name,
};

function toItem(row: LineRow): GroupItem {
  const base = { id: row.id, seq: row.after, at: row.at.getTime() };
  const by = { id: row.userId, name: row.nameNow ?? row.name };
  if (row.kind === "said")
    return {
      kind: "said",
      ...base,
      from: { kind: "person", ...by },
      text: row.text,
      ...(row.people?.length ? { people: row.people } : {}),
      ...(row.botId ? { joined: row.botId } : { unasked: true as const }),
    };
  return {
    kind: "note",
    ...base,
    note: NOTE_OF[row.kind],
    ...(row.botId ? { botId: row.botId } : {}),
    by,
    ...(row.text ? { text: row.text } : {}),
  };
}

/** Writes a line once; the same id again leaves the first. Returns it as the conversation shows it. */
export async function addLine(db: Database, line: NewLine): Promise<GroupItem> {
  await db.insert(groupLine).values(line).onConflictDoNothing();
  const [row] = await db
    .select(shown)
    .from(groupLine)
    .leftJoin(user, eq(user.id, groupLine.userId))
    .where(and(eq(groupLine.conversation, line.conversation), eq(groupLine.id, line.id)));
  if (!row) throw new Error("A line that was just written is gone.");
  return toItem(row);
}

/** The lines beside the log's entries over `since` and under `end`, oldest first. */
export async function linesIn(
  db: Database,
  conversation: string,
  { since, end }: { since: number; end: number },
): Promise<GroupItem[]> {
  const rows = await db
    .select(shown)
    .from(groupLine)
    .leftJoin(user, eq(user.id, groupLine.userId))
    .where(
      and(
        eq(groupLine.conversation, conversation),
        // What was said before the log's first entry belongs to the first page.
        since > 0 ? gt(groupLine.after, since) : undefined,
        lt(groupLine.after, end),
      ),
    )
    .orderBy(asc(groupLine.after), asc(groupLine.at));
  return rows.map(toItem);
}

/** Things said among people at the end of a group's conversation, oldest first. */
export async function newestSaid(
  db: Database,
  conversation: string,
  count: number,
): Promise<GroupItem[]> {
  const rows = await db
    .select(shown)
    .from(groupLine)
    .leftJoin(user, eq(user.id, groupLine.userId))
    .where(and(eq(groupLine.conversation, conversation), eq(groupLine.kind, "said")))
    .orderBy(desc(groupLine.at))
    .limit(count);
  return rows.reverse().map(toItem);
}

/** Items in the order a conversation shows them: a line stands under the entry it came after. */
export const inOrder = <E extends { item: GroupItem }>(entries: readonly E[]): E[] =>
  [...entries].sort((a, b) => a.item.seq - b.item.seq || a.item.at - b.item.at);

const holding = inArray(groupLine.kind, ["quieted", "unquieted", "stopped", "skipped"]);

/**
 * The entries without what a person's hold caused: Hermes books a member held back as one that
 * passed, or as one that failed to answer when it was named.
 */
export async function withoutHeld<E extends { item: GroupItem }>(
  db: Database,
  conversation: string,
  entries: readonly E[],
): Promise<E[]> {
  const about = ({ item }: E) =>
    item.kind === "note" && (item.note === "passed" || item.note === "failed") ? item.botId : null;
  if (!entries.some(about)) return [...entries];
  const lines = await db
    .select({ after: groupLine.after, kind: groupLine.kind, botId: groupLine.botId })
    .from(groupLine)
    .where(and(eq(groupLine.conversation, conversation), holding))
    .orderBy(asc(groupLine.at));
  if (lines.length === 0) return [...entries];
  return entries.filter((entry) => {
    const botId = about(entry);
    if (!botId) return true;
    const { seq } = entry.item;
    const mine = lines.filter((line) => line.botId === botId);
    if (mine.some(({ kind, after }) => (kind === "stopped" || kind === "skipped") && after === seq))
      return false;
    const last = mine.findLast(
      ({ kind, after }) => (kind === "quieted" || kind === "unquieted") && after < seq,
    );
    return last?.kind !== "quieted";
  });
}

/** The most lines, and bytes of them, one message brings the Bots. */
const CARRIED = 24;
const CARRIED_BYTES = 12_000;
const HEADING =
  "[Said in this group since its last message to you, by people to each other. It asked nothing of " +
  "you: read it, and answer only the message under it.]";

export interface Carried {
  text: string;
  ids: string[];
}

/** One line of a carried message, without an "@" Hermes would call a Bot by. */
const carriedLine = ({ name, text }: { name: string; text: string }): string => {
  const { name: named, quoted } = BotConnection.words;
  return `- ${named(name)}: ${quoted(text.replaceAll("@", "")).replace(/\s*\n\s*/g, "\n  ")}`;
};

/**
 * What people said that no Bot was handed yet, as the next message to the Bots brings it, newest kept
 * when it is long; null for nothing. `ids` are the lines `markTold` takes once the message went.
 */
export async function untold(db: Database, conversation: string): Promise<Carried | null> {
  const rows = await db
    .select({ id: groupLine.id, name: groupLine.name, text: groupLine.text })
    .from(groupLine)
    .where(
      and(
        eq(groupLine.conversation, conversation),
        eq(groupLine.kind, "said"),
        eq(groupLine.told, false),
      ),
    )
    .orderBy(desc(groupLine.at));
  if (rows.length === 0) return null;
  const lines: string[] = [];
  let bytes = 0;
  for (const row of rows.slice(0, CARRIED)) {
    const line = carriedLine(row);
    bytes += Buffer.byteLength(line, "utf8");
    if (bytes > CARRIED_BYTES) break;
    lines.unshift(line);
  }
  if (lines.length < rows.length) lines.unshift("- (Earlier lines left out.)");
  return { text: `${HEADING}\n${lines.join("\n")}\n\n`, ids: rows.map(({ id }) => id) };
}

/** The Bots were handed these lines. */
export async function markTold(
  db: Database,
  conversation: string,
  ids: readonly string[],
): Promise<void> {
  await db
    .update(groupLine)
    .set({ told: true })
    .where(and(eq(groupLine.conversation, conversation), inArray(groupLine.id, [...ids])));
}

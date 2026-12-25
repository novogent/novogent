import { randomBytes } from "node:crypto";

import { severalPeople } from "@novogent/auth/bot-access";
import { BOT_CHAT, readConversationsWith } from "@novogent/auth/conversations";
import type { Database } from "@novogent/db";
import { memoryTrace } from "@novogent/db/schema/memory-notes";
import { groupOfTitle, type CallSession, type RecalledFact } from "@novogent/memory";
import { and, desc, eq, gte, inArray, isNull } from "drizzle-orm";
import { z } from "zod";

import type { Access } from "../access/access";
import { runTeammateAction } from "../company/ability-dispatch";
import type { CompanySource } from "../company/installations";
import type { ReplyNote } from "../schemas/memory";
import { opensFact } from "./opening";
import { writesNow } from "./writes";

// Which facts stood before a reply and what a Bot changed while it wrote it. Hermes keeps neither
// with a message, so the server notes both by the conversation and the time, as ids alone.

/** The most notes a conversation answers at once, the newest first. */
const NOTES_READ = 400;

const factsSchema = z.array(z.object({ id: z.string(), memory: z.string(), observed: z.string() }));

/** The conversation a reply stands in: a chat with one Bot by its topic, or a group. */
export type ReplyPlace = { botId: string; topic: string | null } | { room: string };

/** A turn's session: its id in Hermes, and its checked title with whom the turn is for. */
export interface TraceSession extends Pick<CallSession, "title" | "behind"> {
  id: string | null;
}

/** Where a Bot's session is read, or null for one no person opens as a chat. */
async function placeOf(
  source: CompanySource,
  botId: string,
  { id, title, behind }: TraceSession,
): Promise<{ topic: string | null; room: string | null } | null> {
  const room = groupOfTitle(title);
  if (room) return { topic: null, room };
  if (!id || (behind?.kind !== "person" && behind?.kind !== "shared")) return null;
  const held =
    behind.kind === "person" ? await readConversationsWith(source.db, behind.userId, botId) : null;
  if (held && (id === held.main || held.topics.has(id))) return { topic: id, room: null };
  const found = await runTeammateAction(source, botId, { op: "origin", session: id });
  if (found.op === "origin" && found.topic !== null) return { topic: found.topic, room: null };
  // Hermes names no topic for the Bot Chat, nor for a session it no longer lists.
  if (!held || (held.main ?? BOT_CHAT) !== BOT_CHAT) return null;
  const chat = await runTeammateAction(source, botId, { op: "canonical", session: id });
  return chat.op === "canonical" && chat.main ? { topic: null, room: null } : null;
}

/** Notes what a Bot was given or changed in a conversation, dated `at`, for the reply that follows. */
export async function keepTrace(
  source: CompanySource,
  botId: string,
  session: TraceSession,
  note: { used: readonly RecalledFact[] } | { wrote: string },
  at: Date,
): Promise<void> {
  if ("used" in note && note.used.length === 0) return;
  const place = await placeOf(source, botId, session);
  if (!place) return;
  await source.db.insert(memoryTrace).values({
    id: randomBytes(12).toString("base64url"),
    kind: "used" in note ? "used" : "wrote",
    botId,
    ...place,
    facts: "used" in note ? [...note.used] : [],
    entryId: "wrote" in note ? note.wrote : null,
    at,
  });
}

/**
 * A conversation's notes since a moment, oldest first, each cut to the facts the caller may open. A
 * note that holds none for them is left out, so nobody learns that a private fact stood there.
 */
export async function readReplyNotes(
  db: Database,
  access: Access,
  place: ReplyPlace,
  since: number,
): Promise<ReplyNote[]> {
  const rows = await db
    .select()
    .from(memoryTrace)
    .where(
      and(
        "room" in place
          ? eq(memoryTrace.room, place.room)
          : and(
              eq(memoryTrace.botId, place.botId),
              isNull(memoryTrace.room),
              place.topic === null ? isNull(memoryTrace.topic) : eq(memoryTrace.topic, place.topic),
            ),
        gte(memoryTrace.at, new Date(since)),
      ),
    )
    .orderBy(desc(memoryTrace.at))
    .limit(NOTES_READ);
  const scope = {
    room: "room" in place ? place.room : null,
    several: await severalPeople(db),
  };
  const writes = await writesNow(
    db,
    rows.flatMap(({ entryId }) => (entryId ? [entryId] : [])),
  );
  return rows.reverse().flatMap((row): ReplyNote[] => {
    const { id, botId } = row;
    const at = row.at.getTime();
    if (row.kind === "used") {
      const facts = factsSchema.catch([]).parse(row.facts);
      const count = facts.filter((fact) => opensFact(access, fact, scope)).length;
      return count > 0 ? [{ kind: "used", id, botId, at, count }] : [];
    }
    const write = row.entryId ? writes.get(row.entryId) : undefined;
    if (!write || !opensFact(access, write, scope)) return [];
    const { change, act, state, text } = write;
    return [{ kind: "wrote", id, botId, at, change, act, state, text }];
  });
}

/**
 * The facts behind some notes that the caller may open, each by the id it had at the time. `takesPart`
 * says whether they are in a group now, without which its notes hold nothing for them.
 */
export async function factsOfNotes(
  db: Database,
  access: Access,
  ids: readonly string[],
  takesPart: (room: string) => Promise<boolean>,
): Promise<{ note: string; id: string; memory: string }[]> {
  const rows = await db
    .select()
    .from(memoryTrace)
    .where(inArray(memoryTrace.id, [...ids]));
  const several = await severalPeople(db);
  const writes = await writesNow(
    db,
    rows.flatMap(({ entryId }) => (entryId ? [entryId] : [])),
  );
  const byId = new Map(rows.map((row) => [row.id, row]));
  const rooms = new Set(rows.flatMap(({ room }) => (room ? [room] : [])));
  const closed = new Set<string>();
  for (const room of rooms) if (!(await takesPart(room))) closed.add(room);
  return ids.flatMap((note) => {
    const row = byId.get(note);
    if (!row || (row.room !== null && closed.has(row.room))) return [];
    const write = row.entryId ? writes.get(row.entryId) : undefined;
    const facts = write
      ? [{ id: write.factId, memory: write.memory, observed: write.observed }]
      : factsSchema.catch([]).parse(row.facts);
    return facts
      .filter((fact) => opensFact(access, fact, { room: row.room, several }))
      .map(({ id, memory }) => ({ note, id, memory }));
  });
}

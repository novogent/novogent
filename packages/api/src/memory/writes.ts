import { randomBytes } from "node:crypto";

import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { auditEntry } from "@novogent/db/schema/company";
import { severalPeople } from "@novogent/auth/bot-access";
import {
  parseMemoryKey,
  peerOf,
  PERSON_PEER,
  type MemoryRef,
  type MemoryService,
  type MemoryWrite,
} from "@novogent/memory";
import { ORPCError } from "@orpc/server";
import { and, count, desc, eq, gte, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";

import type { Actor } from "@novogent/db/audit";
import { readEnds, writeEndIn, type FactEnd } from "./ends";

// The audit trail of memory writes (ADR-004, ADR-026). Honcho gives a fact a new id on every
// change, so a record's subject id is `<memory>|<lineage>`: the memory, and the id the fact had
// when Novogent first saw it. Only a lineage's latest change can be undone, as with every record.

export const MEMORY_SUBJECT = "memory";

const factStateSchema = z.object({
  id: z.string(),
  text: z.string(),
  observer: z.string(),
  observed: z.string(),
  end: z
    .object({ until: z.string(), guessed: z.boolean(), asks: z.boolean() })
    .nullable()
    .default(null),
});
/** A fact as a record keeps it: its words, who holds it and its last day. */
type RecordedFact = z.infer<typeof factStateSchema>;
const stateOf = (value: unknown): RecordedFact | null =>
  factStateSchema.nullable().catch(null).parse(value);

const newId = () => randomBytes(12).toString("base64url");
// Two writes in one millisecond tie on `at`; the row's insert order says which came last.
const newestFirst = [desc(auditEntry.at), desc(sql`${auditEntry}.rowid`)] as const;

/** The record a fact belongs to: the lineage a recorded write left it in, or the fact itself. */
async function lineageOf(
  db: Pick<Database, "select">,
  memory: string,
  factId: string,
): Promise<string> {
  const [row] = await db
    .select({ subjectId: auditEntry.subjectId })
    .from(auditEntry)
    .where(
      and(
        eq(auditEntry.subject, MEMORY_SUBJECT),
        inMemory(memory),
        sql`json_extract(${auditEntry.after}, '$.id') = ${factId}`,
      ),
    )
    .orderBy(...newestFirst)
    .limit(1);
  return row?.subjectId ?? `${memory}|${factId}`;
}

/**
 * Records a write a person or a Bot made; returns the entry's id. A changed fact keeps its last day,
 * which moves to its new id, unless `end` sets another or takes it away.
 */
export async function recordMemoryWrite(
  db: Database,
  actor: Actor,
  write: MemoryWrite,
  options: { undoes?: string; partOf?: string; end?: FactEnd | null | undefined } = {},
): Promise<string> {
  const known = write.before ?? write.after;
  const subjectId = known
    ? await lineageOf(db, write.memory, write.before?.id ?? known.id)
    : `${write.memory}|`;
  const { before, after } = write;
  const held = before ? await readEnds(db, write.memory, [before.id]) : null;
  const kept = (before && held?.get(before.id)) ?? null;
  const end = options.end === undefined ? kept : options.end;
  const id = newId();
  await db.transaction(async (tx) => {
    if (kept && before && before.id !== after?.id)
      await writeEndIn(tx, write.memory, before.id, null);
    if (after && (end || before?.id === after.id))
      await writeEndIn(tx, write.memory, after.id, end);
    await tx.insert(auditEntry).values({
      id,
      actorKind: actor.kind,
      actorId: actor.id,
      subject: MEMORY_SUBJECT,
      subjectId,
      before: before && { ...before, end: kept },
      after: after && { ...after, end },
      undoes: options.undoes ?? null,
      partOf: options.partOf ?? null,
    });
    if (options.undoes)
      await tx.update(auditEntry).set({ undoneBy: id }).where(eq(auditEntry.id, options.undoes));
  });
  return id;
}

export class MemoryChangeNotUndoable extends Error {
  override name = "MemoryChangeNotUndoable";
}

/**
 * Refuses a Bot's change of a memory others read through a person's own actions, once several people
 * have accounts: its memory tools save what a turn may, and a person changes the rest themselves.
 */
export function refuseBotWrite(ref: MemoryRef | null): void {
  if (ref?.kind === "person") return;
  throw new ORPCError("FORBIDDEN", {
    message:
      "Other people's turns read that memory, so a person changes it on the Memory page (/company/memory). Save what this conversation needs again with memory_save.",
  });
}

/**
 * Undoes a recorded memory write: the fact it saved or changed is removed and the text it replaced
 * comes back, as a write of its own. Only the latest change of a fact can be undone.
 */
export async function undoMemoryWrite(
  db: Database,
  memory: Pick<MemoryService, "removeFact" | "restore">,
  actor: Actor,
  entryId: string,
  options: { partOf?: string } = {},
): Promise<{ memory: string }> {
  const [entry] = await db
    .select()
    .from(auditEntry)
    .where(and(eq(auditEntry.id, entryId), eq(auditEntry.subject, MEMORY_SUBJECT)))
    .limit(1);
  if (!entry) throw new MemoryChangeNotUndoable(entryId);
  const [latest] = await db
    .select({ id: auditEntry.id })
    .from(auditEntry)
    .where(and(eq(auditEntry.subject, MEMORY_SUBJECT), eq(auditEntry.subjectId, entry.subjectId)))
    .orderBy(...newestFirst)
    .limit(1);
  if (latest?.id !== entry.id) throw new MemoryChangeNotUndoable(entryId);
  const key = entry.subjectId.slice(0, entry.subjectId.indexOf("|"));
  // A part goes back with the organization change it belongs to, which has its own rights.
  if (actor.kind === "bot" && !options.partOf && (await severalPeople(db)))
    refuseBotWrite(parseMemoryKey(key));
  const before = stateOf(entry.before);
  const after = stateOf(entry.after);
  // A change of the last day alone left the fact itself in place.
  const sameFact = before !== null && before.id === after?.id;
  if (after && !sameFact) await memory.removeFact(after.id);
  const back =
    before && !sameFact
      ? { ...before, id: (await memory.restore(before.observer, before.observed, before.text)).id }
      : before;
  await recordMemoryWrite(
    db,
    actor,
    { memory: key, before: after, after: back },
    { undoes: entry.id, end: before?.end ?? null, ...options },
  );
  return { memory: key };
}

/** Whom the fact a write changed is about, as the memory service names them. */
const observed = sql<string>`coalesce(json_extract(${auditEntry.after}, '$.observed'), json_extract(${auditEntry.before}, '$.observed'))`;

/**
 * Leaves out writes about a person other than the reader. `reader` is null while one person has an
 * account here, who then reads all of them.
 */
const readableBy = (reader: string | null) =>
  reader === null
    ? undefined
    : sql`(${observed} is null or substr(${observed}, 1, ${PERSON_PEER.length}) <> ${PERSON_PEER} or ${observed} = ${peerOf({ kind: "person", userId: reader })})`;

/** The person whose lists leave out what is about others; null while there is only one. */
export const readerOf = async (db: Database, userId: string | null): Promise<string | null> =>
  (await severalPeople(db)) ? (userId ?? "") : null;

// An exact prefix: a memory key may hold `_`, which LIKE reads as any character.
/** The recorded writes to one memory. */
export const inMemory = (memory: string) =>
  sql`substr(${auditEntry.subjectId}, 1, ${memory.length + 1}) = ${`${memory}|`}`;

/** A recorded write as the lines under a reply tell it. */
export interface WriteNow {
  change: string;
  memory: string;
  observed: string;
  /** The fact it left, or the one it removed, by the id it had then. */
  factId: string;
  act: "saved" | "changed" | "forgot";
  /**
   * What became of it: still the fact's latest change, undone, or followed by a later one that
   * changed the fact or removed it.
   */
  state: "latest" | "undone" | "changed" | "forgotten";
  /** The fact's words as they are now, and the id it has now; null once it is gone. */
  text: string | null;
  current: string | null;
}

/** Recorded writes by id, each with what became of its fact since. */
export async function writesNow(
  db: Pick<Database, "select">,
  ids: readonly string[],
): Promise<Map<string, WriteNow>> {
  if (ids.length === 0) return new Map();
  const entries = await db
    .select()
    .from(auditEntry)
    .where(and(eq(auditEntry.subject, MEMORY_SUBJECT), inArray(auditEntry.id, [...ids])));
  const subjects = [...new Set(entries.map((entry) => entry.subjectId))];
  const latest = await latestOf(db, subjects);
  return new Map(
    entries.flatMap((entry): [string, WriteNow][] => {
      const before = stateOf(entry.before);
      const after = stateOf(entry.after);
      const fact = after ?? before;
      if (!fact) return [];
      const last = latest.get(entry.subjectId);
      const now = stateOf(last?.after);
      const state =
        entry.undoneBy !== null
          ? "undone"
          : last?.id === entry.id
            ? "latest"
            : now
              ? "changed"
              : "forgotten";
      return [
        [
          entry.id,
          {
            change: entry.id,
            memory: entry.subjectId.slice(0, entry.subjectId.indexOf("|")),
            observed: fact.observed,
            factId: fact.id,
            act: before === null ? "saved" : after === null ? "forgot" : "changed",
            state,
            text: state === "undone" ? null : (now?.text ?? null),
            current: state === "undone" ? null : (now?.id ?? null),
          },
        ],
      ];
    }),
  );
}

/** The newest recorded write of each fact, by the record it belongs to. */
async function latestOf(db: Pick<Database, "select">, subjects: readonly string[]) {
  const rows = await db
    .select()
    .from(auditEntry)
    .where(
      and(eq(auditEntry.subject, MEMORY_SUBJECT), inArray(auditEntry.subjectId, [...subjects])),
    )
    .orderBy(...newestFirst);
  const latest = new Map<string, (typeof rows)[number]>();
  for (const row of rows) if (!latest.has(row.subjectId)) latest.set(row.subjectId, row);
  return latest;
}

/**
 * The id a fact has now, its words and who changed it last, from the id it once had: null once it
 * was removed. A fact no recorded write touched keeps its id, and `text` and `by` are null.
 */
export async function factNow(
  db: Pick<Database, "select">,
  memory: string,
  factId: string,
): Promise<{
  id: string;
  text: string | null;
  by: { kind: Actor["kind"]; id: string | null } | null;
} | null> {
  const subject = await lineageOf(db, memory, factId);
  const last = (await latestOf(db, [subject])).get(subject);
  if (!last) return { id: factId, text: null, by: null };
  const now = stateOf(last.after);
  return now
    ? { id: now.id, text: now.text, by: { kind: last.actorKind, id: last.actorId } }
    : null;
}

/** The memory a recorded write changed and whom it is about, or null when `reader` may open no memory write by that id. */
export async function memoryOfEntry(
  db: Pick<Database, "select">,
  entryId: string,
  reader: string | null,
): Promise<{ memory: string; observed: string } | null> {
  const [entry] = await db
    .select({ subjectId: auditEntry.subjectId, observed })
    .from(auditEntry)
    .where(
      and(eq(auditEntry.id, entryId), eq(auditEntry.subject, MEMORY_SUBJECT), readableBy(reader)),
    )
    .limit(1);
  if (!entry) return null;
  return {
    memory: entry.subjectId.slice(0, entry.subjectId.indexOf("|")),
    observed: entry.observed ?? "",
  };
}

/**
 * The memory writes made since `since` to the memories `readable` names, by key and in every memory
 * when it is null, counted, and the newest of them with who made it; null when there is none. What
 * is about a person other than `reader` is left out.
 */
export async function memoryChangesSince(
  db: Database,
  readable: readonly string[] | null,
  since: number,
  reader: string | null,
) {
  const seen = and(
    readable ? (or(...readable.map(inMemory)) ?? sql`0`) : undefined,
    readableBy(reader),
  );
  const [today] = await db
    .select({ changes: count() })
    .from(auditEntry)
    .where(and(eq(auditEntry.subject, MEMORY_SUBJECT), gte(auditEntry.at, new Date(since)), seen));
  const [newest] = await db
    .select({ subjectId: auditEntry.subjectId })
    .from(auditEntry)
    .where(and(eq(auditEntry.subject, MEMORY_SUBJECT), seen))
    .orderBy(...newestFirst)
    .limit(1);
  const memory = newest ? newest.subjectId.slice(0, newest.subjectId.indexOf("|")) : null;
  const latest = memory ? await recentMemoryWrites(db, memory, 1, reader) : [];
  return { today: today?.changes ?? 0, latest: latest[0] ?? null };
}

/** Whether a write moved a fact's last day and left its words as they were. */
const isDateChange = (before: RecordedFact | null, after: RecordedFact | null): boolean =>
  before !== null &&
  after !== null &&
  before.text === after.text &&
  before.end?.until !== after.end?.until;

/** The latest recorded writes to one memory, newest first, with who made them. */
export async function recentMemoryWrites(
  db: Database,
  memory: string,
  limit: number,
  reader: string | null,
) {
  const rows = await db
    .select({ entry: auditEntry, name: user.name })
    .from(auditEntry)
    .leftJoin(user, and(eq(auditEntry.actorKind, "person"), eq(user.id, auditEntry.actorId)))
    .where(and(eq(auditEntry.subject, MEMORY_SUBJECT), inMemory(memory), readableBy(reader)))
    .orderBy(...newestFirst)
    .limit(limit);
  const latest = new Map<string, string>();
  for (const { entry } of [...rows].reverse()) latest.set(entry.subjectId, entry.id);
  return rows.map(({ entry, name }) => ({
    id: entry.id,
    at: entry.at.getTime(),
    actor: {
      kind: entry.actorKind,
      id: entry.actorId,
      name: entry.actorKind === "person" ? (name ?? null) : entry.actorId,
    },
    before: stateOf(entry.before)?.text ?? null,
    after: stateOf(entry.after)?.text ?? null,
    until: stateOf(entry.after)?.end?.until ?? null,
    dated: isDateChange(stateOf(entry.before), stateOf(entry.after)),
    undone: entry.undoneBy !== null,
    undoes: entry.undoes,
    undoable: latest.get(entry.subjectId) === entry.id,
  }));
}

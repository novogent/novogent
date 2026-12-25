import { severalPeople } from "@novogent/auth/bot-access";
import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { memoryShare } from "@novogent/db/schema/memory-shares";
import {
  groupOfTitle,
  isHealthFact,
  MemoryRefusal,
  MemoryUnavailable,
  memoryKey,
  parseMemoryKey,
  peerOf,
  type CallSession,
  type MemoryService,
  type MemoryWrite,
  type SharedRef,
} from "@novogent/memory";
import { ORPCError } from "@orpc/server";
import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";

import { accessOf, type Access } from "../access/access";
import type { CompanySource } from "../company/installations";
import { isOwnConversation } from "../company/shared";
import type { BotCaller } from "../context";
import { maskSecrets } from "../schemas/bring-over";
import type { ShareArgs, ShareChoice, SharedFact } from "../schemas/memory-shares";
import { companyDay, readEnds, type FactEnd } from "./ends";
import { opensMemory } from "./opening";
import { factNow, recordMemoryWrite, writesNow } from "./writes";

// One sentence a person lets others know (ADR-026). A private conversation writes no shared memory,
// so the Bot asks with `memory_share`, and the person's own yes on their own device is what writes
// it. The Bot hears no answer: until a yes the sentence is a note about that person alone.

type Row = typeof memoryShare.$inferSelect;
interface Fact {
  id: string;
  text: string;
}

const followers = new WeakMap<Database, Set<() => void>>();

/** Hears every change of what people shared, after it is kept; returns the stop. */
export function followShares(db: Database, heard: () => void): () => void {
  const all = followers.get(db) ?? new Set();
  followers.set(db, all);
  all.add(heard);
  return () => void all.delete(heard);
}

/** Tells whoever follows that a share was kept or settled. Called after the write. */
export function sharesChanged(db: Database): void {
  for (const heard of followers.get(db) ?? []) heard();
}

/** The shared fact `id` names as it stands in that memory; null once it is gone. */
async function factOf(
  db: Database,
  memory: MemoryService,
  key: string,
  id: string,
): Promise<Fact | null> {
  const now = await factNow(db, key, id);
  const found = now && (await memory.factMemory(now.id));
  if (!found || memoryKey(found.ref) !== key) return null;
  const { conclusion } = found;
  // A team's memory also holds facts about single people, which no card shows.
  if (conclusion.observed_id !== conclusion.observer_id) return null;
  return { id: conclusion.id, text: conclusion.content };
}

/** Where the sentence would go and what it would replace; refuses one this person may not share. */
export async function shareable(
  db: Database,
  memory: MemoryService,
  access: Access,
  { botId, session }: { botId: string; session: CallSession },
  args: ShareArgs,
): Promise<{ ref: SharedRef; replaces: Fact | null }> {
  if (maskSecrets(args.fact) !== args.fact)
    throw new MemoryRefusal(
      "The sentence holds what looks like a password or a key. Leave it out.",
    );
  if (args.until && args.until < (await companyDay(db)))
    throw new MemoryRefusal(`${args.until} has passed, so nobody needs to know it any more.`);
  const ref = await memory.shareTarget(botId, session, args.memory);
  if (!opensMemory(access, ref))
    throw new MemoryRefusal(
      "The person writing does not lead that team, so they cannot share into its memory. Offer company instead, or leave it as their own.",
    );
  const replaces = args.contradicts
    ? await factOf(db, memory, memoryKey(ref), args.contradicts)
    : null;
  return { ref, replaces };
}

/** The Bot's own note of exactly these words about the person; null when it has none. */
async function ownNote(
  memory: MemoryService,
  botId: string,
  session: CallSession,
  userId: string,
  text: string,
): Promise<string | null> {
  const about = peerOf({ kind: "person", userId });
  const found = await memory.search(botId, session, text, "own");
  return found.find((each) => each.text === text && each.about === about)?.id ?? null;
}

/**
 * A Bot's question whether others may know one sentence. It keeps the sentence for the person
 * alone at once, so a card nobody answers leaves it there; `change` is that recorded write.
 */
export async function askToShare(
  options: CompanySource,
  memory: MemoryService,
  turn: {
    /** Null when the turn's person cannot be read. */
    caller: BotCaller | null;
    session: CallSession;
    hermesSession: string | null;
    run: boolean;
  },
  args: ShareArgs,
  end: FactEnd | null | undefined,
): Promise<{ change: string | null; answer: Record<string, unknown> }> {
  const { db } = options;
  const { caller, session, hermesSession } = turn;
  if (!caller?.person || caller.work || turn.run || groupOfTitle(session.title))
    throw new MemoryRefusal(
      "Only a person in their own conversation with you can be asked this, so nothing is shared. Carry on without asking.",
    );
  const { profile: botId, person } = caller;
  if (!(await severalPeople(db)))
    throw new MemoryRefusal(
      "One person works here, so there is nobody to share with. Save it with memory_save.",
    );
  if (!hermesSession || !(await isOwnConversation(options, botId, person.id, hermesSession)))
    throw new MemoryRefusal(
      "This is not the person's own conversation in Novogent, so nobody can answer the card here. Carry on without asking.",
    );
  const access = await accessOf({ db, session: null, bot: caller });
  if (!access) throw new MemoryRefusal("The person writing has no account here any more.");
  const { ref, replaces } = await shareable(db, memory, access, { botId, session }, args);
  if (args.contradicts && !replaces)
    throw new MemoryRefusal(
      `No fact of ${memoryKey(ref)} has the id you gave in contradicts; search that memory again for it.`,
    );
  let change: string | null = null;
  if (!(await ownNote(memory, botId, session, person.id, args.fact))) {
    const write = await memory.save({ kind: "bot", profile: botId }, args.fact, session);
    change = await recordMemoryWrite(db, { kind: "bot", id: botId }, write, { end });
  }
  return {
    change,
    answer: {
      asked: true,
      message:
        "Asked. A card under your reply shows the person the exact sentence with a yes and a no. " +
        "Until they say yes it is kept for them alone, and you are not told the answer: do not say " +
        "that others know it, and do not ask again. A yes typed in the chat shares nothing, so " +
        "point to the card then. End your reply without repeating the sentence.",
    },
  };
}

/** Whether the caller is in charge of the memory: an owner of the company's, whoever opens a team's. */
export const inCharge = (access: Access, memory: string): boolean =>
  access.owner || parseMemoryKey(memory)?.kind === "team";

/** A sentence on its way into a shared memory. */
interface Sentence {
  ref: SharedRef;
  text: string;
  until: string | null;
  replaces: Fact | null;
}

/**
 * The same sentence in that memory from an answer of `userId`'s that was cut off before it was kept
 * here, as the write that saved it; null when there is none. Another person's own copy is not it,
 * because an undo would take theirs away.
 */
async function savedBefore(
  db: Database,
  memory: MemoryService,
  userId: string,
  { ref, text, until }: Sentence,
): Promise<MemoryWrite | null> {
  const key = memoryKey(ref);
  const same = (await memory.searchIn(ref, text)).filter((each) => each.text === text);
  const ends = await readEnds(
    db,
    key,
    same.map(({ id }) => id),
  );
  const peer = peerOf(ref);
  for (const { id } of same) {
    const by = (await factNow(db, key, id))?.by;
    if (by && (by.id !== userId || (ends.get(id)?.until ?? null) !== until)) continue;
    return { memory: key, before: null, after: { id, text, observer: peer, observed: peer } };
  }
  return null;
}

/** Writes a shared sentence as `userId`'s own act, in place of `replaces` when there is one. */
export async function shareSentence(
  db: Database,
  memory: MemoryService,
  userId: string,
  sentence: Sentence,
): Promise<string> {
  const { ref, text, until, replaces } = sentence;
  const write = replaces
    ? await memory.update(null, { id: null }, replaces.id, text)
    : ((await savedBefore(db, memory, userId, sentence)) ?? (await memory.save(ref, text)));
  // A fact it replaces may have had a last day of its own, which was not this sentence's.
  const end = until ? { until, guessed: false, asks: isHealthFact(text) } : null;
  return recordMemoryWrite(db, { kind: "person", id: userId }, write, { end });
}

/** Takes away the person's own note of a sentence everybody has now, so no stale copy is recalled. */
export async function dropOwnNote(
  db: Database,
  memory: MemoryService,
  at: { botId: string; session: CallSession; userId: string; text: string },
): Promise<void> {
  try {
    const note = await ownNote(memory, at.botId, at.session, at.userId, at.text);
    if (!note) return;
    const write = await memory.forget(null, { id: null }, note);
    await recordMemoryWrite(db, { kind: "person", id: at.userId }, write);
  } catch (error) {
    // The sentence is shared already; a second copy of it only repeats the same words.
    if (!(error instanceof MemoryUnavailable || error instanceof MemoryRefusal)) throw error;
  }
}

/** How many sentences a memory's page and For you show at most, the newest first. */
const SHOWN = 20;
/** How many answers are read for them, since a sentence taken back shows no more. */
const READ = 200;

/** What still stands of `rows`, which come newest first; a sentence a later one replaced is that one. */
async function shownShares(db: Database, rows: { row: Row; author: string }[]) {
  const writes = await writesNow(
    db,
    rows.flatMap(({ row }) => (row.change ? [row.change] : [])),
  );
  const told = new Set<string>();
  const standing = rows.filter(({ row }) => {
    if (row.state === "waiting") return true;
    const now = row.change ? writes.get(row.change)?.current : null;
    if (!now || told.has(`${row.memory}|${now}`)) return false;
    told.add(`${row.memory}|${now}`);
    return true;
  });
  return Promise.all(
    standing.slice(0, SHOWN).map(async ({ row, author }): Promise<SharedFact[]> => {
      const base = { id: row.id, memory: row.memory, author, at: row.createdAt.getTime() };
      if (row.state === "waiting") {
        if (row.text === null) return [];
        const now = row.replacesId ? await factNow(db, row.memory, row.replacesId) : null;
        // Null once that fact was removed, so nothing reads as still holding.
        const replaces = now && (now.text ?? row.replacesText);
        const { text, until } = row;
        return [{ ...base, text, until, fact: null, change: null, changed: false, replaces }];
      }
      const write = row.change ? writes.get(row.change) : undefined;
      if (!write?.current || write.text === null) return [];
      const end = (await readEnds(db, row.memory, [write.current])).get(write.current);
      return [
        {
          ...base,
          text: write.text,
          until: end?.until ?? null,
          fact: write.current,
          change: write.state === "latest" ? write.change : null,
          changed: write.state === "changed" && write.text !== row.text,
          replaces: null,
        },
      ];
    }),
  ).then((all) => all.flat());
}

const withAuthor = (db: Database) =>
  db
    .select({ row: memoryShare, author: user.name })
    .from(memoryShare)
    .innerJoin(user, eq(user.id, memoryShare.userId));

/**
 * What people shared into one memory the caller may open, newest first. A sentence that waits for a
 * choice shows only to its author and to whoever chooses.
 */
export async function recentShares(
  db: Database,
  access: Access,
  memory: string,
): Promise<SharedFact[]> {
  const waiting = and(
    eq(memoryShare.state, "waiting"),
    inCharge(access, memory) ? undefined : eq(memoryShare.userId, access.person?.id ?? ""),
  );
  const rows = await withAuthor(db)
    .where(and(eq(memoryShare.memory, memory), or(eq(memoryShare.state, "kept"), waiting)))
    .orderBy(desc(memoryShare.createdAt))
    .limit(READ);
  return shownShares(db, rows);
}

/** What waits for an owner's choice and what no owner has seen yet, for For you, the choices first. */
export async function newShares(db: Database): Promise<SharedFact[]> {
  const rows = await withAuthor(db)
    .where(
      or(
        eq(memoryShare.state, "waiting"),
        and(eq(memoryShare.state, "kept"), isNull(memoryShare.seenAt)),
      ),
    )
    .orderBy(desc(eq(memoryShare.state, "waiting")), desc(memoryShare.createdAt))
    .limit(READ);
  return shownShares(db, rows);
}

/** Marks shared sentences as seen, so they leave For you; the ones that wait stay. */
export async function seeShares(db: Database, ids: readonly string[]): Promise<void> {
  await db
    .update(memoryShare)
    .set({ seenAt: new Date() })
    .where(and(inArray(memoryShare.id, [...ids]), eq(memoryShare.state, "kept")));
  sharesChanged(db);
}

const choosing = new Set<string>();

/**
 * An owner's choice between a shared fact and the sentence that contradicts it: the new one in its
 * place, the old one alone, or both. A choice made already stands, and a second one is refused.
 */
export async function chooseShare(
  db: Database,
  memory: MemoryService,
  userId: string,
  { id, choice }: { id: string; choice: ShareChoice },
): Promise<void> {
  if (choosing.has(id))
    throw new ORPCError("CONFLICT", { message: "Another choice is being saved." });
  choosing.add(id);
  try {
    const [row] = await db.select().from(memoryShare).where(eq(memoryShare.id, id)).limit(1);
    const ref = row ? parseMemoryKey(row.memory) : null;
    if (!row || !ref || (ref.kind !== "company" && ref.kind !== "team"))
      throw new ORPCError("NOT_FOUND");
    if (row.state !== "waiting" || row.text === null)
      throw new ORPCError("CONFLICT", { message: "Somebody chose already." });
    const settled = { seenAt: new Date(), replacesId: null, replacesText: null };
    if (choice === "old") {
      await db
        .update(memoryShare)
        .set({ ...settled, state: "refused", text: null })
        .where(eq(memoryShare.id, id));
    } else {
      const replaces =
        choice === "new" && row.replacesId
          ? await factOf(db, memory, row.memory, row.replacesId)
          : null;
      const { text, until } = row;
      const change = await shareSentence(db, memory, userId, { ref, text, until, replaces });
      await db
        .update(memoryShare)
        .set({ ...settled, state: "kept", change })
        .where(eq(memoryShare.id, id));
    }
    sharesChanged(db);
  } finally {
    choosing.delete(id);
  }
}

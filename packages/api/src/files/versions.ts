import { randomUUID } from "node:crypto";

import { readReach } from "@novogent/auth/bot-reach";
import { BOT_CHAT, holderOf, solePerson } from "@novogent/auth/conversations";
import { readSharedOne } from "@novogent/auth/shared-conversations";
import type { Database } from "@novogent/db";
import type { Tx } from "@novogent/db/audit";
import { user } from "@novogent/db/schema/auth";
import {
  fileContent,
  fileVersion,
  fileVersionSpace,
  handedFile,
} from "@novogent/db/schema/file-versions";
import { hermesPeer } from "@novogent/db/schema/installations";
import { deliverables } from "@novogent/hermes";
import {
  and,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  lt,
  notExists,
  notInArray,
  sql,
} from "drizzle-orm";

import type { Access } from "../access/access";
import { activeBinding, BindingError } from "../company/bindings";
import { companyBot } from "../company/identity";
import type { CompanySource } from "../company/installations";
import type { HistoryItem } from "../schemas/chat";
import {
  DEFAULT_VERSION_SPACE,
  VERSION_DAYS,
  VERSIONS_MAX,
  type HandedFile,
  type HeldVersions,
  type VersionSpace,
} from "../schemas/file-versions";
import { foldText } from "../schemas/fold-text";
import { digest } from "./attachments";
import { readOffered, refused } from "./downloads";
import { chatPlace, mayOpen, noSuchFile } from "./refs";

// A Bot that hands the same path over again leaves nothing of what it held before, and Hermes keeps
// no copy of a delivered file. So the server copies the content once for each hand-over that differs
// from the last. The copies lie in the database: a backup holds them with the rows that name them,
// and what deletes a conversation for good deletes them too. The people of the conversation read
// them, by the rule its files open with (`refs.ts`).

const DAY_MS = 24 * 60 * 60_000;
/** A message older than this hands nothing over any more: the file may hold later work by now. */
const RECENT_MS = DAY_MS;
const SPACE_ID = "company";
/** SQLite takes a limited number of values in one statement. */
const AT_ONCE = 500;

export interface HandOverPlace {
  botId: string;
  /** Null for the Bot Chat. */
  topic: string | null;
}
type Handed = typeof handedFile.$inferSelect;
type Reader = CompanySource & { access: Access };

const inPlace = ({ botId, topic }: HandOverPlace) =>
  and(eq(handedFile.botId, botId), eq(handedFile.topic, topic ?? ""));

/** One change at a time, so two looks at one chat never copy the same hand-over twice. */
const queues = new WeakMap<Database, Promise<unknown>>();
function inTurn<T>(db: Database, run: () => Promise<T>): Promise<T> {
  const next = (queues.get(db) ?? Promise.resolve()).then(run, run);
  queues.set(
    db,
    next.catch(() => undefined),
  );
  return next;
}

const newestOf = async (tx: Tx, fileId: string) =>
  (
    await tx
      .select()
      .from(fileVersion)
      .where(eq(fileVersion.fileId, fileId))
      .orderBy(desc(fileVersion.at), desc(fileVersion.id))
      .limit(1)
  )[0];

async function addVersion(
  tx: Tx,
  row: Pick<typeof fileVersion.$inferInsert, "fileId" | "rowId" | "fromAt" | "usedBy"> & {
    at: Date;
    size: number;
    bytes: Uint8Array | null;
  },
): Promise<void> {
  const { bytes, ...fields } = row;
  const hash = bytes ? digest(bytes) : null;
  if (bytes && hash)
    await tx
      .insert(fileContent)
      .values({ hash, size: bytes.length, bytes: Buffer.from(bytes) })
      .onConflictDoNothing();
  await tx.insert(fileVersion).values({ id: randomUUID(), hash, ...fields });
}

/** Lets go of what is past its ten versions, its 90 days or the company's space, oldest first. */
async function sweepIn(tx: Tx, now: number): Promise<void> {
  const limit = await spaceIn(tx);
  const sizes = new Map(
    (await tx.select({ hash: fileContent.hash, size: fileContent.size }).from(fileContent)).map(
      ({ hash, size }) => [hash, size],
    ),
  );
  const rows = await tx
    .select({
      id: fileVersion.id,
      fileId: fileVersion.fileId,
      hash: fileVersion.hash,
      at: fileVersion.at,
    })
    .from(fileVersion)
    .orderBy(desc(fileVersion.at), desc(fileVersion.id));
  const seen = new Map<string, number>();
  const gone: string[] = [];
  const kept: { id: string; hash: string; newest: boolean }[] = [];
  const holders = new Map<string, number>();
  for (const { id, fileId, hash, at } of rows) {
    const place = (seen.get(fileId) ?? 0) + 1;
    seen.set(fileId, place);
    if (place > VERSIONS_MAX || at.getTime() < now - VERSION_DAYS * DAY_MS) gone.push(id);
    else if (hash) {
      kept.push({ id, hash, newest: place === 1 });
      holders.set(hash, (holders.get(hash) ?? 0) + 1);
    }
  }
  let used = 0;
  for (const hash of holders.keys()) used += sizes.get(hash) ?? 0;
  // The last version of a file goes only when no earlier one is left to go.
  const oldestFirst = kept.reverse();
  for (const { id, hash } of [
    ...oldestFirst.filter(({ newest }) => !newest),
    ...oldestFirst.filter(({ newest }) => newest),
  ]) {
    if (used <= limit) break;
    gone.push(id);
    const left = (holders.get(hash) ?? 1) - 1;
    holders.set(hash, left);
    if (left === 0) used -= sizes.get(hash) ?? 0;
  }
  for (let from = 0; from < gone.length; from += AT_ONCE)
    await tx.delete(fileVersion).where(inArray(fileVersion.id, gone.slice(from, from + AT_ONCE)));
  await dropUnheld(tx);
  await tx.delete(handedFile).where(
    and(
      lt(handedFile.lastAt, new Date(now - RECENT_MS)),
      notExists(
        tx
          .select({ one: sql`1` })
          .from(fileVersion)
          .where(eq(fileVersion.fileId, handedFile.id)),
      ),
    ),
  );
}

const dropUnheld = (tx: Tx) =>
  tx
    .delete(fileContent)
    .where(
      notInArray(
        fileContent.hash,
        tx.select({ hash: fileVersion.hash }).from(fileVersion).where(isNotNull(fileVersion.hash)),
      ),
    );

export const sweepVersions = (db: Database, now = Date.now()): Promise<void> =>
  inTurn(db, () => db.transaction((tx) => sweepIn(tx, now), { behavior: "immediate" }));

/** Deletes every copy of a conversation's files, or of all a Bot's, in the caller's transaction. */
export async function dropVersionsIn(
  tx: Tx,
  { botId, topic }: { botId: string; topic?: string },
): Promise<void> {
  const files = tx
    .select({ id: handedFile.id })
    .from(handedFile)
    .where(topic === undefined ? eq(handedFile.botId, botId) : inPlace({ botId, topic }));
  await tx.delete(fileVersion).where(inArray(fileVersion.fileId, files));
  await tx
    .delete(handedFile)
    .where(topic === undefined ? eq(handedFile.botId, botId) : inPlace({ botId, topic }));
  await dropUnheld(tx);
}

/**
 * The file as it was when the message of `at` handed it over; null for one it cannot say so of: it
 * is gone, or was written since and may hold another conversation's work.
 */
async function readAsHanded(
  source: CompanySource,
  botId: string,
  path: string,
  at: number,
): Promise<Uint8Array | null> {
  const query = { door: "deliverable", path, before: at } as const;
  try {
    const remote = await source.installations?.remoteBinding(botId);
    if (remote) {
      const file = await remote.home.download(remote.bot, query);
      await remote.verify();
      if (file.kind !== "deliverable") throw new BindingError("mismatch");
      return file.bytes;
    }
    const hub = await source.hermes(botId);
    const file = await readOffered(hub, companyBot(hub, botId), "deliverable", path, {
      before: at,
    });
    return "bytes" in file ? file.bytes : null;
  } catch (error) {
    if (refused(error)) return null;
    throw error;
  }
}

/**
 * Keeps a copy of each file the last day's replies in `items` handed over, where it differs from the
 * last copy. `items` still hold the files' own paths. Only a path's newest hand-over counts, because
 * the file holds that content alone.
 */
export async function keepHandedOver(
  source: CompanySource,
  place: HandOverPlace,
  items: readonly HistoryItem[],
  now = Date.now(),
): Promise<void> {
  const { db } = source;
  const named = new Map<
    string,
    { name: string; kind: "image" | "file"; size: number; at: number; rowId: number | null }
  >();
  for (const item of items) {
    if (item.kind !== "message" || item.role !== "assistant" || item.at === null) continue;
    const at = Math.round(item.at * 1000);
    if (at < now - RECENT_MS) continue;
    for (const { path, name, kind, size } of item.files ?? [])
      if ((named.get(path)?.at ?? -1) < at)
        named.set(path, { name, kind, size, at, rowId: item.rowId });
  }
  if (named.size === 0) return;
  await inTurn(db, async () => {
    // A Bot kept off the working folder hands over none of its files.
    if (!(await readReach(db, place.botId)).files) return;
    const looked = new Map(
      (
        await db
          .select({ path: handedFile.path, lastAt: handedFile.lastAt })
          .from(handedFile)
          .where(and(inPlace(place), inArray(handedFile.path, [...named.keys()])))
      ).map(({ path, lastAt }) => [path, lastAt.getTime()]),
    );
    for (const [path, { name, kind, size, at, rowId }] of named) {
      if ((looked.get(path) ?? -1) >= at) continue;
      const large = size > deliverables.MAX_DELIVERABLE_BYTES;
      const bytes = large ? null : await readAsHanded(source, place.botId, path, at);
      if (!bytes && !large) continue;
      await db.transaction(
        async (tx) => {
          const lastAt = new Date(at);
          const [file] = await tx
            .insert(handedFile)
            .values({
              id: randomUUID(),
              botId: place.botId,
              topic: place.topic ?? "",
              path,
              name,
              kind,
              lastAt,
            })
            .onConflictDoUpdate({
              target: [handedFile.botId, handedFile.topic, handedFile.path],
              set: { name, kind, lastAt },
            })
            .returning({ id: handedFile.id });
          if (!file) return;
          const newest = await newestOf(tx, file.id);
          const same = bytes
            ? newest?.hash === digest(bytes)
            : newest?.hash === null && newest.size === size;
          if (same) return;
          await addVersion(tx, {
            fileId: file.id,
            at: lastAt,
            rowId,
            size: bytes?.length ?? size,
            bytes,
          });
          await sweepIn(tx, now);
        },
        { behavior: "immediate" },
      );
    }
  });
}

// ── What a list says of them ────────────────────────────────────────────────

/** What people and Bots add to a name for another take of the same work, in both languages. */
const TAKES =
  /(?:[\s._-]*\(\d+\)|[\s._-]*v(?:er|ersion)?[\s._-]?\d+(?:\.\d+)*|[\s._-]+(?:\d{1,2}|\d{4}-\d{2}-\d{2}|rev(?:ision)?[\s._-]?\d*|final|copy|draft|new|updated|son|kopya|taslak|yeni|guncel|surum[\s._-]?\d*))$/;

/** A file's name without what marks another take of it, so `proposal-v2.docx` meets `Proposal.docx`. */
export function workName(name: string): string {
  const { folded } = foldText(name);
  const dot = folded.lastIndexOf(".");
  const ending = dot > 0 ? folded.slice(dot) : "";
  let stem = dot > 0 ? folded.slice(0, dot) : folded;
  for (;;) {
    const shorter = stem.replace(TAKES, "");
    // What is left names the work only while it holds a letter; a date alone is the whole name.
    if (shorter === stem || !/\p{L}/u.test(shorter)) return stem + ending;
    stem = shorter;
  }
}

/** The files of a conversation that hold a version, newest first, with how many each holds. */
const heldIn = (db: Database, place: HandOverPlace) =>
  db
    .select({
      id: handedFile.id,
      path: handedFile.path,
      name: handedFile.name,
      at: handedFile.lastAt,
      count: count(fileVersion.id),
    })
    .from(handedFile)
    .innerJoin(fileVersion, eq(fileVersion.fileId, handedFile.id))
    .where(inPlace(place))
    .groupBy(handedFile.id)
    .orderBy(desc(handedFile.lastAt));

/** What is held of each file of a conversation, by its path; nothing where its Bot gives no files. */
export async function heldVersions(
  db: Database,
  place: HandOverPlace,
): Promise<ReadonlyMap<string, HeldVersions>> {
  const rows = await heldIn(db, place);
  if (rows.length === 0 || !(await readReach(db, place.botId)).files) return new Map();
  const takes = new Map<string, number>();
  for (const { name } of rows) takes.set(workName(name), (takes.get(workName(name)) ?? 0) + 1);
  return new Map(
    rows.map(({ id, path, name, count: held }) => [
      path,
      { id, count: held, others: (takes.get(workName(name)) ?? 1) - 1 },
    ]),
  );
}

/** The page of history with what is held of each file it hands over, before its paths are signed. */
export async function withVersions(
  db: Database,
  place: HandOverPlace,
  items: HistoryItem[],
): Promise<HistoryItem[]> {
  if (!items.some((item) => item.kind === "message" && item.files?.length)) return items;
  const held = await heldVersions(db, place);
  if (held.size === 0) return items;
  return items.map((item) =>
    item.kind === "message" && item.files
      ? {
          ...item,
          files: item.files.map((file) => {
            const versions = held.get(file.path);
            return versions ? { ...file, versions } : file;
          }),
        }
      : item,
  );
}

// ── One file ────────────────────────────────────────────────────────────────

/** The file, when the reader is in the conversation it was handed over in and its Bot is here. */
async function openHanded(source: Reader, id: string): Promise<Handed> {
  const [file] = await source.db.select().from(handedFile).where(eq(handedFile.id, id)).limit(1);
  if (
    !file ||
    !(await readReach(source.db, file.botId)).files ||
    !(await mayOpen(source, { botId: file.botId, place: chatPlace(file.topic) }))
  )
    throw noSuchFile();
  // A deleted Bot's chats are closed until it is restored, and so are its files.
  await activeBinding(source.db, file.botId).catch((error: unknown) => {
    throw error instanceof BindingError ? noSuchFile() : error;
  });
  return file;
}

/** Whether the Bot works on another computer, from the record, because that one may be off now. */
async function worksElsewhere(db: Database, botId: string): Promise<boolean> {
  const { installationId } = await activeBinding(db, botId);
  const [peer] = await db
    .select({ id: hermesPeer.installationId })
    .from(hermesPeer)
    .where(eq(hermesPeer.installationId, installationId))
    .limit(1);
  return peer !== undefined;
}

/** Whether the caller answers for the conversation: its one person, or whoever hosts a shared one. */
async function answersFor({ db, access }: Reader, { botId, topic }: Handed): Promise<boolean> {
  const { person } = access;
  if (!person) return false;
  const shared = topic ? await readSharedOne(db, topic) : null;
  const holder = shared ? shared.host : await holderOf(db, botId, topic || BOT_CHAT);
  return holder === person.id;
}

export async function readHandedFile(source: Reader, id: string): Promise<HandedFile> {
  const { db } = source;
  const file = await openHanded(source, id);
  const { botId, name, kind } = file;
  const versions = await db
    .select({
      id: fileVersion.id,
      at: fileVersion.at,
      rowId: fileVersion.rowId,
      size: fileVersion.size,
      hash: fileVersion.hash,
      fromAt: fileVersion.fromAt,
      by: user.name,
    })
    .from(fileVersion)
    .leftJoin(user, eq(user.id, fileVersion.usedBy))
    .where(eq(fileVersion.fileId, id))
    .orderBy(desc(fileVersion.at), desc(fileVersion.id));
  if (versions.length === 0) throw noSuchFile();
  const topic = file.topic || null;
  const work = workName(name);
  const others = (await heldIn(db, { botId, topic })).filter(
    (other) => other.id !== id && workName(other.name) === work,
  );
  return {
    id,
    botId,
    topic,
    name,
    kind,
    versions: versions.map(({ at, hash, fromAt, by, ...version }) => ({
      ...version,
      at: at.getTime(),
      kept: hash !== null,
      back: fromAt ? { to: fromAt.getTime(), by } : null,
    })),
    others: others.map((other) => ({
      id: other.id,
      name: other.name,
      at: other.at.getTime(),
      count: other.count,
    })),
    canUse: !(await worksElsewhere(db, botId)),
    canForget: await answersFor(source, file),
  };
}

async function contentOf(db: Database, fileId: string, versionId: string) {
  const [row] = await db
    .select({
      at: fileVersion.at,
      hash: fileContent.hash,
      size: fileContent.size,
      bytes: fileContent.bytes,
    })
    .from(fileVersion)
    .innerJoin(fileContent, eq(fileContent.hash, fileVersion.hash))
    .where(and(eq(fileVersion.id, versionId), eq(fileVersion.fileId, fileId)))
    .limit(1);
  if (!row) throw noSuchFile();
  return row;
}

export async function readVersion(source: Reader, id: string, versionId: string): Promise<File> {
  const file = await openHanded(source, id);
  const { bytes } = await contentOf(source.db, id, versionId);
  return new File([new Uint8Array(bytes)], file.name, { type: "application/octet-stream" });
}

/** Why an earlier version could not take the file's place. */
export class VersionUnusable extends Error {
  override name = "VersionUnusable";
  constructor(readonly reason: "elsewhere" | "changed" | "gone") {
    super(reason);
  }
}

/**
 * Writes an earlier version to the file's own path and lists it as the newest, so nothing is lost.
 * Answers with the version that was in use, which `goBackTo` returns to.
 */
export async function goBackTo(
  source: Reader,
  id: string,
  versionId: string,
): Promise<{ before: string | null }> {
  const { db, access } = source;
  const file = await openHanded(source, id);
  const { botId, path } = file;
  if (await worksElsewhere(db, botId)) throw new VersionUnusable("elsewhere");
  return inTurn(db, async () => {
    const wanted = await contentOf(db, id, versionId);
    const hub = await source.hermes(botId);
    const bot = companyBot(hub, botId);
    const current = await deliverables
      .readDeliverable(hub.install, bot, path)
      .catch((error: unknown) => {
        if (refused(error)) throw new VersionUnusable("gone");
        throw error;
      });
    const hash = digest(current.bytes);
    const newest = await db.transaction((tx) => newestOf(tx, id));
    // What the file holds since its last hand-over is lost by the write, so it is kept first. With
    // several people it may be another conversation's work, which this one's people must not read.
    const unseen = newest?.hash !== hash;
    if (unseen && !(await solePerson(db))) throw new VersionUnusable("changed");
    const there = hash === wanted.hash;
    if (there && !unseen) return { before: null };
    await deliverables.replaceDeliverable(hub.install, bot, path, wanted.bytes);
    const now = Date.now();
    return db.transaction(
      async (tx) => {
        if (unseen && !there)
          await addVersion(tx, {
            fileId: id,
            at: new Date(now - 1),
            size: current.bytes.length,
            bytes: current.bytes,
          });
        const before = (await newestOf(tx, id))?.id ?? null;
        await addVersion(tx, {
          fileId: id,
          at: new Date(now),
          fromAt: wanted.at,
          usedBy: access.person?.id ?? null,
          size: wanted.size,
          bytes: wanted.bytes,
        });
        await tx
          .update(handedFile)
          .set({ lastAt: new Date(now) })
          .where(eq(handedFile.id, id));
        await sweepIn(tx, now);
        return { before };
      },
      { behavior: "immediate" },
    );
  });
}

/** Deletes every copy of the file; the file itself stays with its Bot. */
export async function forgetVersions(source: Reader, id: string): Promise<void> {
  const file = await openHanded(source, id);
  if (!(await answersFor(source, file))) throw noSuchFile();
  await inTurn(source.db, () =>
    source.db.transaction(
      async (tx) => {
        await tx.delete(fileVersion).where(eq(fileVersion.fileId, id));
        // The row stays a day without a version, so the next look does not copy the file again.
        await tx.update(handedFile).set({ lastAt: new Date() }).where(eq(handedFile.id, id));
        await dropUnheld(tx);
      },
      { behavior: "immediate" },
    ),
  );
}

// ── The company's space ─────────────────────────────────────────────────────

const spaceIn = async (db: Pick<Database, "select">): Promise<number> =>
  (
    await db
      .select({ bytes: fileVersionSpace.bytes })
      .from(fileVersionSpace)
      .where(eq(fileVersionSpace.id, SPACE_ID))
      .limit(1)
  )[0]?.bytes ?? DEFAULT_VERSION_SPACE;

export async function readVersionSpace(db: Database): Promise<VersionSpace> {
  const [row] = await db
    .select({ used: sql<number>`coalesce(sum(${fileContent.size}), 0)` })
    .from(fileContent);
  return { limit: await spaceIn(db), used: row?.used ?? 0 };
}

/** A smaller space lets go of the oldest versions at the next hourly look, so a slip costs nothing. */
export async function writeVersionSpace(
  db: Database,
  userId: string,
  bytes: number,
): Promise<VersionSpace> {
  const set = { bytes, updatedAt: new Date(), updatedBy: userId };
  await db
    .insert(fileVersionSpace)
    .values({ id: SPACE_ID, ...set })
    .onConflictDoUpdate({ target: fileVersionSpace.id, set });
  return readVersionSpace(db);
}

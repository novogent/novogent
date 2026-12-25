import { createHash } from "node:crypto";

import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { user } from "@novogent/db/schema/auth";
import { memoryTrace } from "@novogent/db/schema/memory-notes";
import {
  groupMessage,
  sharedConversation,
  sharedConversationBot,
  sharedConversationPerson,
  type NamedPerson,
} from "@novogent/db/schema/shared";
import { and, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";

// Conversations with chosen participants (ADR-029). Whoever comes in later reads what was said
// before, so only the host adds somebody, and only a topic opened to everyone with its Bot takes
// people in by itself. A group's Bots can change.

type Reader = Pick<Database, "select">;

const adder = alias(user, "adder");

export type SharedKind = "group" | "topic";

export interface Participant {
  id: string;
  name: string;
}

/** How somebody who was not there from the start came in. */
export interface Joined {
  at: number;
  /** The name of who added them; null when they came in with their access to the Bot. */
  by: string | null;
}

export interface SharedConversation {
  id: string;
  kind: SharedKind;
  /** Who may take others out: its opener, or once they left whoever is first by id. */
  host: string | null;
  /** The Bots in it now. */
  botIds: string[];
  /** Whoever is given `share` on its Bot later reads it too. */
  everyone: boolean;
  /** Everyone who reads it now. */
  people: (Participant & { joined?: Joined })[];
}

/** Names one set of readers, so a sender can say whom they had in front of them. */
export const audienceOf = (userIds: readonly string[]): string =>
  createHash("sha256")
    .update(JSON.stringify([...new Set(userIds)].sort()))
    .digest("hex")
    .slice(0, 32);

/** The audit subject of who takes part in a conversation; its entries hold nothing that was said. */
export const SHARED_CONVERSATION = "sharedConversation";

const parts = ({ kind, botIds, everyone, people }: Omit<SharedConversation, "id" | "host">) => ({
  kind,
  botIds,
  everyone,
  people: people.map(({ id }) => id),
});

/** Opens a conversation for `people`, before anything is said in it. */
export async function openSharedIn(
  tx: Tx,
  actor: Actor,
  given: {
    id: string;
    kind: SharedKind;
    createdBy: string;
    botIds: string[];
    people: string[];
    everyone?: boolean;
  },
): Promise<void> {
  const { id, kind, createdBy, botIds, people, everyone } = given;
  await tx.insert(sharedConversation).values({ id, kind, createdBy, everyone });
  await tx
    .insert(sharedConversationBot)
    .values([...new Set(botIds)].map((botId) => ({ conversation: id, botId })));
  await tx
    .insert(sharedConversationPerson)
    .values([...new Set([createdBy, ...people])].map((userId) => ({ conversation: id, userId })));
  const opened = await readSharedOne(tx, id);
  await recordChange(tx, {
    actor,
    at: await entryMoment(tx, Date.now()),
    subject: SHARED_CONVERSATION,
    subjectId: id,
    before: null,
    after: opened && parts(opened),
    undoes: null,
  });
}

/** Changes the Bots of a recorded group; one that leaves stays on record (`leftAt`). */
export async function setSharedBotsIn(
  tx: Tx,
  actor: Actor,
  { id, botIds }: { id: string; botIds: readonly string[] },
): Promise<void> {
  const before = await readSharedOne(tx, id);
  if (!before) return;
  const at = await entryMoment(tx, Date.now());
  const left = before.botIds.filter((botId) => !botIds.includes(botId));
  const joined = botIds.filter((botId) => !before.botIds.includes(botId));
  if (left.length === 0 && joined.length === 0) return;
  if (left.length)
    await tx
      .update(sharedConversationBot)
      .set({ leftAt: at })
      .where(
        and(
          eq(sharedConversationBot.conversation, id),
          inArray(sharedConversationBot.botId, [...left]),
        ),
      );
  for (const botId of joined)
    await tx
      .insert(sharedConversationBot)
      .values({ conversation: id, botId })
      .onConflictDoUpdate({
        target: [sharedConversationBot.conversation, sharedConversationBot.botId],
        set: { leftAt: null },
      });
  const after = await readSharedOne(tx, id);
  await recordChange(tx, {
    actor,
    at,
    subject: SHARED_CONVERSATION,
    subjectId: id,
    before: parts(before),
    after: after && parts(after),
    undoes: null,
  });
}

/** Forgets a conversation that was deleted in Hermes, and which facts stood behind its replies. */
export async function deleteShared(db: Database, id: string): Promise<void> {
  await db.delete(sharedConversation).where(eq(sharedConversation.id, id));
  await db.delete(memoryTrace).where(eq(memoryTrace.room, id));
}

/** The recorded conversations among `ids`. */
export async function readShared(
  db: Reader,
  ids: readonly string[],
): Promise<ReadonlyMap<string, SharedConversation>> {
  if (ids.length === 0) return new Map();
  const wanted = [...new Set(ids)];
  const [rows, bots, people] = await Promise.all([
    db.select().from(sharedConversation).where(inArray(sharedConversation.id, wanted)),
    db
      .select()
      .from(sharedConversationBot)
      .where(inArray(sharedConversationBot.conversation, wanted))
      .orderBy(sharedConversationBot.botId),
    db
      .select({
        of: sharedConversationPerson.conversation,
        id: user.id,
        name: user.name,
        at: sharedConversationPerson.joinedAt,
        by: adder.name,
      })
      .from(sharedConversationPerson)
      .innerJoin(user, eq(user.id, sharedConversationPerson.userId))
      .leftJoin(adder, eq(adder.id, sharedConversationPerson.addedBy))
      .where(
        and(
          inArray(sharedConversationPerson.conversation, wanted),
          isNull(sharedConversationPerson.endedAt),
          // A closed account keeps its part for the day it is opened again, and reads nothing now.
          isNull(user.closedAt),
        ),
      )
      .orderBy(user.id),
  ]);
  return new Map(
    rows.map(({ id, kind, createdBy, everyone }) => {
      const here = people.flatMap(({ of, at, by, ...person }) =>
        of === id ? [{ ...person, ...(at ? { joined: { at: at.getTime(), by } } : {}) }] : [],
      );
      const host = here.some((person) => person.id === createdBy)
        ? createdBy
        : (here[0]?.id ?? null);
      const botIds = bots.flatMap((bot) =>
        bot.conversation === id && bot.leftAt === null ? [bot.botId] : [],
      );
      return [id, { id, kind, host, botIds, everyone, people: here }];
    }),
  );
}

export const readSharedOne = async (db: Reader, id: string): Promise<SharedConversation | null> =>
  (await readShared(db, [id])).get(id) ?? null;

/** The Bot's topics several people were given, whoever still reads them. */
export async function sharedTopicsOf(db: Reader, botId: string): Promise<ReadonlySet<string>> {
  const rows = await db
    .select({ id: sharedConversation.id })
    .from(sharedConversation)
    .innerJoin(sharedConversationBot, eq(sharedConversationBot.conversation, sharedConversation.id))
    .where(and(eq(sharedConversation.kind, "topic"), eq(sharedConversationBot.botId, botId)));
  return new Set(rows.map(({ id }) => id));
}

/** Whether the person takes part in the conversation now. */
export async function hasPart(db: Reader, id: string, userId: string): Promise<boolean> {
  const [part] = await db
    .select({ userId: sharedConversationPerson.userId })
    .from(sharedConversationPerson)
    .where(
      and(
        eq(sharedConversationPerson.conversation, id),
        eq(sharedConversationPerson.userId, userId),
        isNull(sharedConversationPerson.endedAt),
      ),
    );
  return part !== undefined;
}

/** The topics of each Bot the person takes part in with others. */
export async function readTopicParts(
  db: Reader,
  userId: string,
): Promise<{ botId: string; topic: string }[]> {
  return db
    .select({ botId: sharedConversationBot.botId, topic: sharedConversation.id })
    .from(sharedConversationPerson)
    .innerJoin(sharedConversation, eq(sharedConversation.id, sharedConversationPerson.conversation))
    .innerJoin(sharedConversationBot, eq(sharedConversationBot.conversation, sharedConversation.id))
    .where(
      and(
        eq(sharedConversation.kind, "topic"),
        eq(sharedConversationPerson.userId, userId),
        isNull(sharedConversationPerson.endedAt),
      ),
    );
}

/** Ends one person's part. Returns whether they had one. */
export async function endPartIn(
  tx: Tx,
  actor: Actor,
  { id, userId, by }: { id: string; userId: string; by: string },
): Promise<boolean> {
  const before = await readSharedOne(tx, id);
  const at = await entryMoment(tx, Date.now());
  const ended = await tx
    .update(sharedConversationPerson)
    .set({ endedAt: at, endedBy: by })
    .where(
      and(
        eq(sharedConversationPerson.conversation, id),
        eq(sharedConversationPerson.userId, userId),
        isNull(sharedConversationPerson.endedAt),
      ),
    )
    .returning({ userId: sharedConversationPerson.userId });
  if (!before || ended.length === 0) return false;
  const after = await readSharedOne(tx, id);
  await recordChange(tx, {
    actor,
    at,
    subject: SHARED_CONVERSATION,
    subjectId: id,
    before: parts(before),
    after: after && parts(after),
    undoes: null,
  });
  return true;
}

/** Every Bot whose words the conversation holds, those a group no longer has included. */
export async function botsEverIn(db: Reader, id: string): Promise<string[]> {
  const rows = await db
    .select({ botId: sharedConversationBot.botId })
    .from(sharedConversationBot)
    .where(eq(sharedConversationBot.conversation, id));
  return rows.map(({ botId }) => botId);
}

/** Lets people into a conversation that goes on, also somebody who was out of it. */
export async function addPeopleIn(
  tx: Tx,
  actor: Actor,
  { id, people, by }: { id: string; people: readonly string[]; by: string },
): Promise<void> {
  const before = await readSharedOne(tx, id);
  const joining = [...new Set(people)].filter(
    (userId) => !before?.people.some((person) => person.id === userId),
  );
  if (!before || joining.length === 0) return;
  const at = await entryMoment(tx, Date.now());
  const part = { joinedAt: at, addedBy: by, endedAt: null, endedBy: null };
  await tx
    .insert(sharedConversationPerson)
    .values(joining.map((userId) => ({ conversation: id, userId, ...part })))
    .onConflictDoUpdate({
      target: [sharedConversationPerson.conversation, sharedConversationPerson.userId],
      set: part,
    });
  const after = await readSharedOne(tx, id);
  await recordChange(tx, {
    actor,
    at,
    subject: SHARED_CONVERSATION,
    subjectId: id,
    before: parts(before),
    after: after && parts(after),
    undoes: null,
  });
}

/**
 * Lets somebody who was given `share` on the Bot into its topics that are open to everyone. Whoever
 * left one or was taken out of it stays out until its host adds them.
 */
export async function joinOpenTopicsIn(
  tx: Tx,
  { userId, botId, at }: { userId: string; botId: string; at: Date },
): Promise<void> {
  const open = await tx
    .select({ id: sharedConversation.id })
    .from(sharedConversation)
    .innerJoin(sharedConversationBot, eq(sharedConversationBot.conversation, sharedConversation.id))
    .where(and(eq(sharedConversation.everyone, true), eq(sharedConversationBot.botId, botId)));
  if (open.length === 0) return;
  await tx
    .insert(sharedConversationPerson)
    .values(open.map(({ id }) => ({ conversation: id, userId, joinedAt: at })))
    .onConflictDoUpdate({
      target: [sharedConversationPerson.conversation, sharedConversationPerson.userId],
      set: { joinedAt: at, addedBy: null, endedAt: null },
      setWhere: and(
        isNotNull(sharedConversationPerson.endedAt),
        isNull(sharedConversationPerson.endedBy),
      ),
    });
}

/** Ends the person's part in every conversation with the Bot. */
export async function endPartsIn(
  tx: Tx,
  { userId, botId, at }: { userId: string; botId: string; at: Date },
): Promise<void> {
  await tx
    .update(sharedConversationPerson)
    .set({ endedAt: at })
    .where(
      and(
        eq(sharedConversationPerson.userId, userId),
        isNull(sharedConversationPerson.endedAt),
        inArray(
          sharedConversationPerson.conversation,
          tx
            .select({ id: sharedConversationBot.conversation })
            .from(sharedConversationBot)
            .where(eq(sharedConversationBot.botId, botId)),
        ),
      ),
    );
}

export async function keepAuthor(
  db: Database,
  row: typeof groupMessage.$inferInsert,
): Promise<void> {
  await db.insert(groupMessage).values(row).onConflictDoNothing();
}

export interface MessageAuthor extends Participant {
  /** The name the message was labelled with when it was sent. */
  label: string;
  /** The people the message named, as it was written. */
  people: NamedPerson[];
  /** What the server put before the message for the Bots; empty for nothing. */
  before: string;
}

/** Who wrote each of a room's messages, by the id it has in the room's log. */
export async function readAuthors(
  db: Reader,
  conversation: string,
  eventIds: readonly string[],
): Promise<ReadonlyMap<string, MessageAuthor>> {
  if (eventIds.length === 0) return new Map();
  const rows = await db
    .select({
      eventId: groupMessage.eventId,
      id: groupMessage.userId,
      label: groupMessage.name,
      name: user.name,
      people: groupMessage.people,
      before: groupMessage.before,
    })
    .from(groupMessage)
    .leftJoin(user, eq(user.id, groupMessage.userId))
    .where(
      and(
        eq(groupMessage.conversation, conversation),
        inArray(groupMessage.eventId, [...eventIds]),
      ),
    );
  return new Map(
    rows.map(({ eventId, id, label, name, people, before }) => [
      eventId,
      { id, label, name: name ?? label, people: people ?? [], before: before ?? "" },
    ]),
  );
}

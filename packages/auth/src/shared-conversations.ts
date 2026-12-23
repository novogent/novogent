import { createHash } from "node:crypto";

import type { Database } from "@novogent/db";
import { entryMoment, recordChange, type Actor, type Tx } from "@novogent/db/audit";
import { user } from "@novogent/db/schema/auth";
import {
  groupMessage,
  sharedConversation,
  sharedConversationBot,
  sharedConversationPerson,
} from "@novogent/db/schema/shared";
import { and, eq, inArray, isNull } from "drizzle-orm";

// Conversations with chosen participants (ADR-029). Which people take part is settled when one is
// opened and only ever shrinks, so nobody is shown what was said to a smaller audience. A group's
// Bots can change.

type Reader = Pick<Database, "select">;

export type SharedKind = "group" | "topic";

export interface Participant {
  id: string;
  name: string;
}

export interface SharedConversation {
  id: string;
  kind: SharedKind;
  /** Who may take others out: its opener, or once they left whoever is first by id. */
  host: string | null;
  /** The Bots in it now. */
  botIds: string[];
  /** Everyone who reads it now. */
  people: Participant[];
}

/** Names one set of readers, so a sender can say whom they had in front of them. */
export const audienceOf = (userIds: readonly string[]): string =>
  createHash("sha256")
    .update(JSON.stringify([...new Set(userIds)].sort()))
    .digest("hex")
    .slice(0, 32);

/** The audit subject of who takes part in a conversation; its entries hold nothing that was said. */
export const SHARED_CONVERSATION = "sharedConversation";

const parts = ({ kind, botIds, people }: Omit<SharedConversation, "id" | "host">) => ({
  kind,
  botIds,
  people: people.map(({ id }) => id),
});

/** Opens a conversation for `people`, before anything is said in it. */
export async function openSharedIn(
  tx: Tx,
  actor: Actor,
  given: { id: string; kind: SharedKind; createdBy: string; botIds: string[]; people: string[] },
): Promise<void> {
  const { id, kind, createdBy, botIds, people } = given;
  await tx.insert(sharedConversation).values({ id, kind, createdBy });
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

/** Forgets a conversation that was deleted in Hermes. */
export async function deleteShared(db: Database, id: string): Promise<void> {
  await db.delete(sharedConversation).where(eq(sharedConversation.id, id));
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
      .select({ of: sharedConversationPerson.conversation, id: user.id, name: user.name })
      .from(sharedConversationPerson)
      .innerJoin(user, eq(user.id, sharedConversationPerson.userId))
      .where(
        and(
          inArray(sharedConversationPerson.conversation, wanted),
          isNull(sharedConversationPerson.endedAt),
        ),
      )
      .orderBy(user.id),
  ]);
  return new Map(
    rows.map(({ id, kind, createdBy }) => {
      const here = people.flatMap(({ of, ...person }) => (of === id ? [person] : []));
      const host = here.some((person) => person.id === createdBy)
        ? createdBy
        : (here[0]?.id ?? null);
      const botIds = bots.flatMap((bot) =>
        bot.conversation === id && bot.leftAt === null ? [bot.botId] : [],
      );
      return [id, { id, kind, host, botIds, people: here }];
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

/** Ends the person's part in every conversation with the Bot; a right given back opens none again. */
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
  row: { conversation: string; eventId: string; userId: string; name: string },
): Promise<void> {
  await db.insert(groupMessage).values(row).onConflictDoNothing();
}

export interface MessageAuthor extends Participant {
  /** The name the message was labelled with when it was sent. */
  label: string;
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
    rows.map(({ eventId, id, label, name }) => [eventId, { id, label, name: name ?? label }]),
  );
}

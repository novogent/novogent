import type { Database } from "@novogent/db";
import type { Tx } from "@novogent/db/audit";
import { user } from "@novogent/db/schema/auth";
import { auditEntry } from "@novogent/db/schema/company";
import { botConversation } from "@novogent/db/schema/conversations";
import { invitation } from "@novogent/db/schema/invitations";
import { trash } from "@novogent/db/schema/trash";
import { and, eq, isNotNull, min, ne } from "drizzle-orm";

import { accessRecord, BOT_ACCESS } from "./bot-access";
import { hasPart, readTopicParts } from "./shared-conversations";

// Whose conversation each session of a Bot is (ADR-029). Hermes keeps one `Bot Chat` per profile
// and does not know people, so Novogent records the person of each session here. A row is written
// once and never moves to another person.

/** The session Hermes finds by its title, in place of a session id. */
export const BOT_CHAT = "Bot Chat";

type Reader = Pick<Database, "select">;

/** What one person holds of one Bot. */
export interface Conversations {
  /** The session the Bot opens on for them, {@link BOT_CHAT} for Hermes's own; null before the first. */
  main: string | null;
  /** Their topics by session id, with the title they gave. */
  topics: ReadonlyMap<string, string | null>;
  /** The topics they take part in with others, which are nobody's own. */
  shared: ReadonlySet<string>;
}

/**
 * The deleted topics that can still come back, by their session. Hermes keeps such a session and
 * lists it, so nothing may show or open one that is named here.
 */
export async function deletedTopics(db: Reader): Promise<ReadonlySet<string>> {
  const rows = await db.select({ topic: trash.topic }).from(trash).where(isNotNull(trash.topic));
  return new Set(rows.flatMap(({ topic }) => topic ?? []));
}

const NONE: Conversations = { main: null, topics: new Map(), shared: new Set() };

/** What `userId` holds, by Bot. */
export async function readConversations(
  db: Reader,
  userId: string,
): Promise<ReadonlyMap<string, Conversations>> {
  const [rows, parts, deleted] = await Promise.all([
    db.select().from(botConversation).where(eq(botConversation.userId, userId)),
    readTopicParts(db, userId),
    deletedTopics(db),
  ]);
  const held = new Map<
    string,
    { main: string | null; topics: Map<string, string | null>; shared: Set<string> }
  >();
  const of = (botId: string) => {
    const known = held.get(botId) ?? { main: null, topics: new Map(), shared: new Set() };
    held.set(botId, known);
    return known;
  };
  for (const row of rows)
    if (row.main) of(row.botId).main = row.session;
    else if (!deleted.has(row.session)) of(row.botId).topics.set(row.session, row.title);
  for (const { botId, topic } of parts) if (!deleted.has(topic)) of(botId).shared.add(topic);
  return held;
}

export async function readConversationsWith(
  db: Reader,
  userId: string,
  botId: string,
): Promise<Conversations> {
  return (await readConversations(db, userId)).get(botId) ?? NONE;
}

/** The person whose conversation the session is; null when it is nobody's. */
export async function holderOf(db: Reader, botId: string, session: string): Promise<string | null> {
  const [row] = await db
    .select({ userId: botConversation.userId })
    .from(botConversation)
    .where(and(eq(botConversation.botId, botId), eq(botConversation.session, session)));
  return row?.userId ?? null;
}

/**
 * Whether the person is in the conversation, alone or with others; `topic` null is the `Bot Chat`.
 * Nobody is in a deleted topic until it is restored.
 */
export async function isInConversation(
  db: Reader,
  botId: string,
  userId: string,
  topic: string | null,
): Promise<boolean> {
  if (topic !== null && (await deletedTopics(db)).has(topic)) return false;
  if ((await holderOf(db, botId, topic ?? BOT_CHAT)) === userId) return true;
  return topic !== null && hasPart(db, topic, userId);
}

/** Gives `userId` the Bot's own `Bot Chat` while nobody holds it and they have no other main one. */
export async function takeBotChatIn(tx: Tx, botId: string, userId: string): Promise<void> {
  await tx
    .insert(botConversation)
    .values({ botId, session: BOT_CHAT, userId, main: true })
    .onConflictDoNothing();
}

/**
 * The only person who ever had an account here, whose conversations with the Bots are therefore all
 * their own; null once an invitation was used or a second account exists.
 */
export async function solePerson(db: Reader): Promise<string | null> {
  const accounts = await db.select({ id: user.id }).from(user).limit(2);
  const [only] = accounts;
  if (!only || accounts.length > 1) return null;
  const used = await db
    .select({ id: invitation.id })
    .from(invitation)
    .where(isNotNull(invitation.usedAt))
    .limit(1);
  return used.length === 0 ? only.id : null;
}

/**
 * Records `session` as the person's: their main conversation, or a topic. Answers whose it is
 * afterwards, which is another person's when they recorded it first.
 */
export async function keepConversation(
  db: Database,
  row: { botId: string; session: string; userId: string; main: boolean; title?: string | null },
): Promise<string | null> {
  await db.insert(botConversation).values(row).onConflictDoNothing();
  return holderOf(db, row.botId, row.session);
}

/** Points the person's main conversation at the session Hermes opened in place of a lost one. */
export async function replaceMain(
  db: Database,
  at: { botId: string; userId: string },
  session: string,
): Promise<void> {
  await db
    .update(botConversation)
    .set({ session })
    .where(
      and(
        eq(botConversation.botId, at.botId),
        eq(botConversation.userId, at.userId),
        eq(botConversation.main, true),
        ne(botConversation.session, BOT_CHAT),
      ),
    );
}

export async function titleTopic(
  db: Database,
  at: { botId: string; session: string },
  title: string,
): Promise<void> {
  await db
    .update(botConversation)
    .set({ title })
    .where(and(eq(botConversation.botId, at.botId), eq(botConversation.session, at.session)));
}

/**
 * Until when a topic nobody is recorded for is surely this person's (ms): the moment another
 * account was made, for whoever holds the Bot's `Bot Chat`. Only one who was alone with the Bot
 * holds it, so what was opened before the others came is theirs. In a company that came with several
 * accounts already, it is the moment the server gave the holder the Bot. Zero for anyone else.
 */
export async function aloneUntil(db: Reader, botId: string, userId: string): Promise<number> {
  if ((await holderOf(db, botId, BOT_CHAT)) !== userId) return 0;
  const [others] = await db
    .select({ first: min(user.createdAt) })
    .from(user)
    .where(ne(user.id, userId));
  if (!others?.first) return Number.POSITIVE_INFINITY;
  const [given] = await db
    .select({ at: min(auditEntry.at) })
    .from(auditEntry)
    .where(
      and(
        eq(auditEntry.subject, BOT_ACCESS),
        eq(auditEntry.subjectId, accessRecord(botId, userId)),
        eq(auditEntry.actorKind, "system"),
      ),
    );
  return Math.max(new Date(others.first).getTime(), given?.at ? new Date(given.at).getTime() : 0);
}

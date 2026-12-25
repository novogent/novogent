import { createHash } from "node:crypto";

import { accessChanged } from "@novogent/auth/bot-access";
import {
  aloneUntil,
  BOT_CHAT,
  deletedTopics,
  holderOf,
  keepConversation,
  readConversations,
  readConversationsWith,
  replaceMain,
  solePerson,
  takeBotChatIn,
} from "@novogent/auth/conversations";
import { readShared, readSharedOne } from "@novogent/auth/shared-conversations";
import { NoSuchTopic, PERSON_CHAT_TITLE } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";

import type { Access } from "../access/access";
import type { DecisionView } from "../schemas/company";
import type { Topic } from "../schemas/topics";
import { runMemoryAction, runTeammateAction } from "./ability-dispatch";
import { BindingError } from "./bindings";
import { runChat } from "./chat-dispatch";
import type { CompanySource } from "./installations";
import { sharedTopic, takesPart, toAudience } from "./shared";

// Which Hermes session a person's chat with a Bot is (ADR-029). Hermes has one `Bot Chat` per
// profile; it stays with whoever was alone with the Bot, and everyone else gets a session of their
// own. A session id a caller names is checked here, so knowing one opens nothing.

type Source = CompanySource;

/** Main sessions this process saw Hermes hold, so one deleted outside Novogent is made again once. */
const checked = new WeakMap<Source["db"], Set<string>>();
const opening = new WeakMap<Source["db"], Map<string, Promise<string | null>>>();
const pair = (botId: string, userId: string) => JSON.stringify([botId, userId]);

/** The same title for the same person and Bot, so two first opens get one session from Hermes. */
export const personChatTitle = (botId: string, userId: string): string =>
  `Private chat ${createHash("sha256").update(pair(botId, userId)).digest("hex").slice(0, 16)}`;

/** Every topic the Bot holds, without the deleted ones. */
export async function listTopicRows(
  source: Source,
  botId: string,
  archived: boolean,
  signal?: AbortSignal,
): Promise<Topic[]> {
  const reply = await runChat(
    source,
    botId,
    { kind: "topic", action: { op: "list", archived } },
    signal,
  );
  if (reply.kind !== "topic" || reply.result.op !== "list") throw new BindingError("mismatch");
  const deleted = await deletedTopics(source.db);
  return reply.result.topics.filter(({ id }) => !deleted.has(id));
}

/**
 * The topics among `rows` that are the person's. One nobody is recorded for becomes theirs when it
 * was opened while they were alone with the Bot; any other stays closed to everyone.
 */
export async function ownTopics(
  source: Source,
  botId: string,
  userId: string,
  rows: readonly Topic[],
): Promise<Topic[]> {
  const held = await readConversationsWith(source.db, userId, botId);
  const until = await aloneUntil(source.db, botId, userId);
  const own: Topic[] = [];
  for (const row of rows) {
    if (PERSON_CHAT_TITLE.test(row.title ?? "")) continue;
    const kept = held.topics.get(row.id);
    if (kept !== undefined) {
      own.push(kept !== null && shows(row.title, kept) ? { ...row, title: kept } : row);
      continue;
    }
    if (!(row.startedAt !== null && row.startedAt < until)) continue;
    const holder = await keepConversation(source.db, {
      botId,
      session: row.id,
      userId,
      main: false,
    });
    if (holder === userId) own.push(row);
  }
  return own;
}

/** Whether Hermes's title is the person's own, or that one numbered because another chat has it. */
const shows = (title: string | null, own: string): boolean =>
  title !== null && title.startsWith(`${own} #`) && /^ #\d+$/.test(title.slice(own.length));

/** Whether the profile still holds the session, whatever title it has now. */
export async function stands(source: Source, botId: string, session: string): Promise<boolean> {
  const found = await runMemoryAction(source, botId, { op: "sessionSource", session });
  if (found.op !== "sessionSource") throw new BindingError("mismatch");
  return found.source !== null;
}

/**
 * The session Hermes holds, or opens now, under the person's title. A title is no proof of whose a
 * session is, so one that others read or that is somebody else's is refused.
 */
async function openMain(source: Source, botId: string, userId: string): Promise<string> {
  const { db } = source;
  const reply = await runChat(source, botId, {
    kind: "topic",
    action: { op: "person", title: personChatTitle(botId, userId) },
  });
  if (reply.kind !== "topic" || reply.result.op !== "person") throw new BindingError("mismatch");
  const { session } = reply.result;
  const holder = await holderOf(db, botId, session);
  if ((holder !== null && holder !== userId) || (await readSharedOne(db, session)))
    throw new NoSuchTopic(session);
  return session;
}

/** The person's main conversation: null for the Bot's `Bot Chat`, else its session id. */
async function mainOf(source: Source, botId: string, userId: string): Promise<string | null> {
  const { db } = source;
  let { main } = await readConversationsWith(db, userId, botId);
  if (main === null && (await solePerson(db)) === userId) {
    await db.transaction((tx) => takeBotChatIn(tx, botId, userId), { behavior: "immediate" });
    ({ main } = await readConversationsWith(db, userId, botId));
  }
  if (main === BOT_CHAT) return null;
  const key = pair(botId, userId);
  const seen = checked.get(db) ?? new Set<string>();
  checked.set(db, seen);
  if (main !== null && (seen.has(key) || (await stands(source, botId, main)))) {
    seen.add(key);
    return main;
  }
  const session = await openMain(source, botId, userId);
  if (main === null) {
    const holder = await keepConversation(db, { botId, session, userId, main: true });
    if (holder !== userId) {
      // The person took another main conversation meanwhile, or the session is recorded for someone.
      ({ main } = await readConversationsWith(db, userId, botId));
      if (main === null) throw new NoSuchTopic(session);
      return main === BOT_CHAT ? null : main;
    }
    accessChanged(db);
  } else if (main !== session) {
    await replaceMain(db, { botId, userId }, session);
    accessChanged(db);
  }
  seen.add(key);
  return session;
}

/**
 * The conversation a call means: the person's main one for no `topic`, or the topic when it is
 * theirs. Null is the Bot's `Bot Chat`. Anybody else's answers like one that never existed.
 */
export async function conversationFor(
  source: Source,
  botId: string,
  userId: string,
  topic: string | null | undefined,
): Promise<string | null> {
  if (topic === null || topic === undefined) {
    const open = opening.get(source.db) ?? new Map<string, Promise<string | null>>();
    opening.set(source.db, open);
    const key = pair(botId, userId);
    const running = open.get(key) ?? mainOf(source, botId, userId);
    open.set(key, running);
    try {
      return await running;
    } finally {
      if (open.get(key) === running) open.delete(key);
    }
  }
  const held = await readConversationsWith(source.db, userId, botId);
  if (held.main === topic && topic !== BOT_CHAT) return topic;
  if (held.topics.has(topic)) return topic;
  // Only somebody who was alone with the Bot has topics nobody is recorded for.
  if (
    (await aloneUntil(source.db, botId, userId)) > 0 &&
    (await holderOf(source.db, botId, topic)) === null
  )
    for (const archived of [false, true]) {
      const rows = (await listTopicRows(source, botId, archived)).filter(({ id }) => id === topic);
      if ((await ownTopics(source, botId, userId, rows)).length > 0) return topic;
    }
  throw new NoSuchTopic(topic);
}

/** The topics among `rows` the caller reads: their own, and those they take part in with others. */
export async function topicsFor(
  source: Source & { access: Access },
  botId: string,
  rows: readonly Topic[],
): Promise<Topic[]> {
  const { access, db } = source;
  const { person } = access;
  if (!person) return [];
  const own = new Map(
    (access.may(botId, "message") ? await ownTopics(source, botId, person.id, rows) : []).map(
      (topic) => [topic.id, topic],
    ),
  );
  const shared = await readShared(
    db,
    rows.map(({ id }) => id),
  );
  return rows.flatMap((row): Topic[] => {
    const with_ = shared.get(row.id);
    if (with_) return takesPart(access, with_) ? [{ ...row, audience: toAudience(with_) }] : [];
    const mine = own.get(row.id);
    return mine ? [mine] : [];
  });
}

/**
 * Refuses to name, pin, archive or delete the caller's main conversation, or a topic others read too
 * when someone else started it: what one of them changes there changes for all.
 */
export async function requireTopic(
  source: Source & { access: Access },
  botId: string,
  topic: string,
): Promise<void> {
  const { id } = source.access.requirePerson();
  const shared = await sharedTopic(source.db, source.access, botId, topic);
  if (shared) {
    if (shared.host === id) return;
    throw new ORPCError("FORBIDDEN", {
      message: "Only whoever started this conversation names, pins, archives or deletes it.",
    });
  }
  const { topics } = await readConversationsWith(source.db, id, botId);
  if (!topics.has(topic)) throw new NoSuchTopic(topic);
}

/**
 * The Hermes sessions among `sessions` that are the person's conversations. Hermes names the Bot
 * Chat's session by its own id, which only its home can tell.
 */
export async function ownSessions(
  source: Source,
  botId: string,
  userId: string,
  sessions: ReadonlySet<string>,
): Promise<ReadonlySet<string>> {
  if ((await solePerson(source.db)) === userId) {
    const deleted = await deletedTopics(source.db);
    return new Set([...sessions].filter((id) => !deleted.has(id)));
  }
  const { main, topics, shared } = await readConversationsWith(source.db, userId, botId);
  const own = new Set(
    [...sessions].filter((id) => id === main || topics.has(id) || shared.has(id)),
  );
  if (main !== BOT_CHAT) return own;
  for (const session of sessions) {
    if (own.has(session) || (await holderOf(source.db, botId, session)) !== null) continue;
    const chat = await runTeammateAction(source, botId, { op: "canonical", session }).catch(
      () => null,
    );
    if (!chat) break;
    if (chat.op === "canonical" && chat.main) {
      own.add(session);
      break;
    }
  }
  return own;
}

/** The decisions with the chat each came from as the caller opens it, and none that is not theirs. */
export async function withOwnChats(
  { db, access }: Pick<Source, "db"> & { access: Access },
  views: readonly DecisionView[],
): Promise<DecisionView[]> {
  const { person } = access;
  if (!person) return [...views];
  if ((await solePerson(db)) === person.id) {
    const deleted = await deletedTopics(db);
    return views.map((view) =>
      view.topic !== null && deleted.has(view.topic) ? { ...view, topic: null } : view,
    );
  }
  const held = await readConversations(db, person.id);
  return views.map((view) => {
    const by = view.bot === null ? undefined : held.get(view.bot);
    return view.topic !== null && (by?.topics.has(view.topic) || by?.shared.has(view.topic))
      ? view
      : { ...view, topic: null };
  });
}

/** Looks for the person's main session again at their next call, after Hermes said it is gone. */
export function recheckMain(source: Source, botId: string, userId: string): void {
  checked.get(source.db)?.delete(pair(botId, userId));
}

/** Records a topic Hermes made from a conversation of the person's; its session is always a new one. */
export async function keepNewTopic(
  source: Source,
  row: { botId: string; userId: string },
  topic: Topic,
): Promise<void> {
  const holder = await keepConversation(source.db, { ...row, session: topic.id, main: false });
  if (holder !== row.userId) throw new NoSuchTopic(topic.id);
}

/** Records a topic Hermes just made for the person; false when it already is somebody else's. */
export async function keepTopic(
  source: Source,
  row: { botId: string; userId: string },
  topic: Topic,
  title: string | null,
): Promise<boolean> {
  const { db } = source;
  const holder = await holderOf(db, row.botId, topic.id);
  if (holder !== null) return holder === row.userId;
  if ((await readShared(db, [topic.id])).size > 0) return false;
  // A titled create opens a session that holds the title already, whoever made that one.
  if (
    topic.messages > 0 &&
    !(topic.startedAt !== null && topic.startedAt < (await aloneUntil(db, row.botId, row.userId)))
  )
    return false;
  return (
    (await keepConversation(db, { ...row, session: topic.id, main: false, title })) === row.userId
  );
}

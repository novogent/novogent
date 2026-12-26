import { accessChanged, claimAsOwnerIn, readRights } from "@novogent/auth/bot-access";
import {
  BOT_CHAT,
  deletedTopics,
  isInConversation,
  readConversationsWith,
} from "@novogent/auth/conversations";
import {
  audienceOf,
  botsEverIn,
  openSharedIn,
  readSharedOne,
  setSharedBotsIn,
  sharedTopicsOf,
  type SharedConversation,
  type SharedKind,
} from "@novogent/auth/shared-conversations";
import type { Database } from "@novogent/db";
import type { Actor } from "@novogent/db/audit";
import { openAccount } from "@novogent/auth/people";
import { user } from "@novogent/db/schema/auth";

import type { Access } from "../access/access";
import type { Audience } from "../schemas/shared";
import { runTeammateAction } from "./ability-dispatch";
import type { CompanySource } from "./installations";

// Conversations with chosen participants (ADR-029), as the server answers for one caller. Taking
// part needs both: being one of its people, and holding `share` on every Bot in it.

export function toAudience({ people, host, everyone }: SharedConversation): Audience {
  return {
    people,
    everyone,
    host,
    revision: audienceOf(people.map(({ id }) => id)),
  };
}

export const takesPart = (
  access: Access,
  { people, botIds }: Pick<SharedConversation, "people" | "botIds">,
): boolean =>
  access.person !== null &&
  people.some(({ id }) => id === access.person?.id) &&
  botIds.length > 0 &&
  botIds.every((botId) => access.may(botId, "share"));

/** The Bot's topic the caller shares with others; null for any other session and a deleted one. */
export async function sharedTopic(
  db: Database,
  access: Access,
  botId: string,
  topic: string,
): Promise<SharedConversation | null> {
  const found = await readSharedOne(db, topic);
  return found?.kind === "topic" &&
    found.botIds.includes(botId) &&
    takesPart(access, found) &&
    !(await deletedTopics(db)).has(topic)
    ? found
    : null;
}

/** Whether `userId`, whose rights `access` holds, still takes part in the chat with the Bot. */
export async function inChat(
  db: Database,
  access: Access,
  { botId, topic, userId }: { botId: string; topic: string | null; userId: string },
): Promise<boolean> {
  if (topic !== null && (await readSharedOne(db, topic)))
    return (await sharedTopic(db, access, botId, topic)) !== null;
  return access.may(botId, "message") && isInConversation(db, botId, userId, topic);
}

/**
 * Whether the caller may act on the chat a client named. Without a topic that is their main chat
 * with the Bot, whichever session holds it, and it may not have begun yet.
 */
export async function inNamedChat(
  db: Database,
  access: Access,
  place: { botId: string; topic: string | null; userId: string },
): Promise<boolean> {
  return place.topic === null ? access.may(place.botId, "message") : inChat(db, access, place);
}

/** The people besides `except` who may be brought into a conversation with every one of the Bots. */
export async function peopleFor(
  db: Pick<Database, "select" | "selectDistinct">,
  botIds: readonly string[],
  except: string,
): Promise<{ id: string; name: string }[]> {
  const all = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(openAccount)
    .orderBy(user.name);
  const may = await Promise.all(
    all.map(async ({ id }) => {
      if (id === except) return false;
      const rights = await readRights(db, id);
      return botIds.every((botId) => rights.get(botId)?.share === true);
    }),
  );
  return all.filter((_, at) => may[at]);
}

/** Somebody picked for a conversation may not be brought into one with these Bots. */
export class PersonNotAllowed extends Error {
  override name = "PersonNotAllowed";
}

/**
 * Records who a new conversation is for: the people picked, or everyone who may share its Bots.
 * Everyone's right is read in the same transaction, so a right taken away meanwhile leaves its
 * person out rather than in.
 */
export async function openShared(
  db: Database,
  actor: Actor,
  given: {
    id: string;
    kind: SharedKind;
    createdBy: string;
    botIds: string[];
    people: string[] | "everyone";
  },
): Promise<void> {
  await db.transaction(
    async (tx) => {
      const allowed = new Set(
        (await peopleFor(tx, given.botIds, given.createdBy)).map(({ id }) => id),
      );
      const everyone = given.people === "everyone";
      const people = given.people === "everyone" ? [...allowed] : given.people;
      if (people.some((id) => id !== given.createdBy && !allowed.has(id)))
        throw new PersonNotAllowed();
      const own = await readRights(tx, given.createdBy);
      if (!given.botIds.every((botId) => own.get(botId)?.share)) throw new PersonNotAllowed();
      for (const id of [given.createdBy, ...people]) await claimAsOwnerIn(tx, id, given.botIds);
      await openSharedIn(tx, actor, { ...given, people, everyone });
    },
    { behavior: "immediate" },
  );
  accessChanged(db);
}

/** Who the host may still add: whoever may share every Bot whose words the conversation holds. */
export async function peopleToAdd(
  db: Pick<Database, "select" | "selectDistinct">,
  conversation: SharedConversation,
): Promise<{ id: string; name: string }[]> {
  const here = new Set(conversation.people.map(({ id }) => id));
  const allowed = await peopleFor(db, await botsEverIn(db, conversation.id), "");
  return allowed.filter(({ id }) => !here.has(id));
}

/**
 * Records other Bots for a group. Everyone who reads it must hold `share` on each of them, read in
 * the same transaction, so nobody loses the group by a change somebody else makes. `by` started a
 * group nobody recorded, with the Bots it held until now.
 */
export async function changeSharedBots(
  db: Database,
  actor: Actor,
  given: { id: string; from: string[]; botIds: string[]; by: string },
): Promise<void> {
  const { id, from, botIds, by } = given;
  await db.transaction(
    async (tx) => {
      const recorded = await readSharedOne(tx, id);
      const readers = recorded?.people.map((person) => person.id) ?? [by];
      const joining = botIds.filter((botId) => !(recorded?.botIds ?? from).includes(botId));
      const allowed = new Set((await peopleFor(tx, joining, "")).map((person) => person.id));
      if (readers.some((reader) => !allowed.has(reader))) throw new PersonNotAllowed();
      for (const reader of readers) await claimAsOwnerIn(tx, reader, joining);
      if (!recorded)
        await openSharedIn(tx, actor, {
          id,
          kind: "group",
          createdBy: by,
          botIds: from,
          people: [],
        });
      await setSharedBotsIn(tx, actor, { id, botIds });
    },
    { behavior: "immediate" },
  );
  accessChanged(db);
}

/** Declared by every procedure that sends: the readers changed since the sender saw them. */
export const AUDIENCE_ERROR = { AUDIENCE_CHANGED: { status: 409 } } as const;

/**
 * Whether a message written for the readers `seen` names may go to the conversation. One that names
 * none goes only where the sender alone reads.
 */
export async function sameAudience(
  db: Database,
  id: string | null | undefined,
  seen: string | undefined,
  sender: string,
): Promise<boolean> {
  const found = id ? await readSharedOne(db, id) : null;
  if (!found) return true;
  if (seen === undefined) return found.people.length === 1 && found.people[0]?.id === sender;
  return seen === audienceOf(found.people.map((person) => person.id));
}

/** Whether the Bot's session is a conversation the person has with it alone. */
export async function isOwnConversation(
  source: CompanySource,
  botId: string,
  userId: string,
  session: string,
): Promise<boolean> {
  const { main, topics } = await readConversationsWith(source.db, userId, botId);
  const own = (id: string) => id === main || topics.has(id);
  if (own(session)) return true;
  if (main === BOT_CHAT) {
    const found = await runTeammateAction(source, botId, { op: "canonical", session });
    if (found.op === "canonical" && found.main) return true;
  }
  const found = await runTeammateAction(source, botId, { op: "origin", session });
  return found.op === "origin" && found.topic !== null && own(found.topic);
}

/**
 * Whether the Bot's session is a topic several people read. Hermes gives a long chat a new session
 * as it compacts it, so one that is not known by its id is traced to its topic.
 */
export async function inSharedTopic(
  source: CompanySource,
  botId: string,
  session: string,
): Promise<boolean> {
  const topics = await sharedTopicsOf(source.db, botId);
  if (topics.size === 0) return false;
  if (topics.has(session)) return true;
  const found = await runTeammateAction(source, botId, { op: "origin", session });
  return found.op === "origin" && found.topic !== null && topics.has(found.topic);
}

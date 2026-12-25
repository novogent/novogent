import { randomUUID } from "node:crypto";

import { accessChanged } from "@novogent/auth/bot-access";
import { readShared } from "@novogent/auth/shared-conversations";
import type { Database } from "@novogent/db";
import type { Actor } from "@novogent/db/audit";
import { user } from "@novogent/db/schema/auth";
import { botConversation } from "@novogent/db/schema/conversations";
import { botDeparture } from "@novogent/db/schema/departures";
import { botMailbox } from "@novogent/db/schema/mail";
import { meetingNote } from "@novogent/db/schema/meetings";
import { trash } from "@novogent/db/schema/trash";
import { workHold } from "@novogent/db/schema/waiting";
import { NoSuchTopic } from "@novogent/hermes";
import { ORPCError } from "@orpc/server";
import { and, desc, eq, inArray } from "drizzle-orm";

import type { Access } from "../access/access";
import { askerId, standingBehind, type Asker } from "../access/authority";
import { dropVersionsIn } from "../files/versions";
import { rosterWatch } from "../live/roster";
import { TRASH_DAYS, type TrashItem } from "../schemas/trash";
import type { Topic } from "../schemas/topics";
import { runRoutineAction } from "./ability-dispatch";
import { BindingError } from "./bindings";
import { budgetDesk } from "./budget";
import { runChat } from "./chat-dispatch";
import { assignCard, companyBoard, moveCard } from "./company-board";
import { decisionDesk } from "./decisions";
import {
  forgetDeparture,
  recordDeparture,
  runningRoutines,
  settleDeparture,
  type Moved,
} from "./departures";
import { directoryOf, discoverBots } from "./identity";
import { companyDirectory, companyHomes, type CompanySource } from "./installations";
import { endCallOf } from "./meetings";
import { atProfile, type ProfileAction } from "./profile-actions";
import { locateProfile, profileChanged, runProfile } from "./profile-dispatch";
import { markBack } from "./quiet-marks";
import { ruleDesk } from "./rules";
import { takesPart } from "./shared";
import { forgetTopic } from "./topic-removal";

// What was deleted and can still come back (ADR-024). Hermes has no trash: a deleted Bot's profile
// stays parked and out of the directory, and a deleted topic's session stays archived and out of
// every list. Once their time is over, Hermes deletes them for good.

type Row = typeof trash.$inferSelect;

const KEPT_MS = TRASH_DAYS * 24 * 60 * 60 * 1000;
/** How long a failed try to delete something for good waits for the next. */
const AGAIN_MS = 60 * 60 * 1000;

/** The topic's Bot is deleted too, so it has nowhere to return to. */
export class BotFirst extends Error {
  override name = "BotFirst";
}

const turns = new WeakMap<Database, Promise<unknown>>();

/** One change at a time, so nothing is restored while it is deleted for good. */
async function inTurn<T>(db: Database, work: () => Promise<T>): Promise<T> {
  const next = (turns.get(db) ?? Promise.resolve()).then(work, work);
  turns.set(
    db,
    next.catch(() => undefined),
  );
  return next;
}

/** Has the Bot's installation read again who is on it, after a Bot left or came back. */
async function reread(source: CompanySource, target: Awaited<ReturnType<typeof homeOf>>) {
  if (target.kind === "local") await discoverBots(target.hub);
  else await source.installations?.remoteRoster(target.id);
}

/** The computer a Bot is or was on, whether or not the directory still lists the Bot. */
async function homeOf(source: CompanySource, installationId: string | null) {
  const home = (await companyHomes(source.db)).find(({ id }) => id === installationId);
  if (!home) throw new BindingError("removed");
  if (home.primary) return { kind: "local" as const, id: home.id, hub: await source.hermes() };
  const other = source.installations?.destination(home.id);
  if (!other) throw new BindingError("unreachable");
  return "signal" in other
    ? { kind: "remote" as const, id: home.id, hub: other }
    : { kind: "local" as const, id: home.id, hub: other };
}

/** Runs one step on a deleted Bot's profile, known by the proof of its folder and never by name. */
async function atDeleted(source: CompanySource, row: Row, action: ProfileAction) {
  const { profile, proof, botId, installationId } = row;
  if (!profile || !proof || !installationId) throw new BindingError("mismatch");
  const target = await homeOf(source, installationId);
  const { profiles } = await target.hub.discover([profile]).catch(() => {
    throw new BindingError("unreachable");
  });
  const found = profiles.find((each) => each.profile.name === profile && each.proof === proof);
  if (!found) throw new BindingError("unknown");
  if (target.kind === "local") await atProfile(target.hub, profile, action);
  else
    await target.hub.profile(
      { bindingId: row.id, botId, installationId, main: false, profile: found.profile, proof },
      action,
    );
  return target;
}

/** The Bot's cards that Hermes would start, or that wait, given back to nobody until it returns. */
async function leaveCards(source: CompanySource, botId: string, asker: Asker): Promise<void> {
  const { columns } = await companyBoard(source);
  for (const { status, cards } of columns)
    if (["todo", "ready", "scheduled", "blocked"].includes(status))
      for (const card of cards)
        if (card.botId === botId)
          await assignCard(source, { id: card.id, botId: null }, asker).catch(() => undefined);
}

/** Gives a Bot that returned the cards it left and nobody took. */
async function takeCardsBack(source: CompanySource, botId: string, asker: Asker): Promise<void> {
  const { columns } = await companyBoard(source);
  for (const { status, cards } of columns) {
    if (status === "done") continue;
    for (const card of cards) {
      if (card.leftBy !== botId || card.botId || card.transferTo) continue;
      const behind = await standingBehind(source.db, { kind: "card", cardId: card.id });
      await assignCard(source, { id: card.id, botId }, behind ?? asker).catch(() => undefined);
    }
  }
}

/** Has a parked Bot that was not deleted after all work as before, with the routines it ran. */
async function workAgain(source: CompanySource, botId: string, asker: Asker): Promise<void> {
  const { db } = source;
  const [left] = await db.select().from(botDeparture).where(eq(botDeparture.botId, botId));
  await runProfile(source, botId, { op: "unpark" }).catch(() => undefined);
  for (const routineId of left ? runningRoutines(left) : [])
    await runRoutineAction(source, botId, { op: "setOn", routineId, on: true }).catch(
      () => undefined,
    );
  await takeCardsBack(source, botId, asker).catch(() => undefined);
  await forgetDeparture(db, botId);
  // Unparking lifted every stop, and a budget's or a pause's still stands.
  await budgetDesk(source)
    .applyNow()
    .catch(() => undefined);
}

/**
 * Deletes a Bot so that it can come back: everything it does stops, and it leaves every list. Its
 * routines, cards and team go to `successor` as before.
 */
export async function deleteBot(
  source: CompanySource,
  by: { actor: Actor; asker: Asker },
  botId: string,
  successor: string | null,
  signal?: AbortSignal,
): Promise<{ id: string; moved: Moved | null }> {
  const { db } = source;
  const person = askerId(by.asker);
  // A second owner deleting it meanwhile finds no Bot, and leaves the first one's record alone.
  const { row, target } = await inTurn(db, async () => {
    const target = await locateProfile(source, botId);
    const { bots } = await companyDirectory(source);
    const name = bots.find((bot) => bot.id === botId)?.name ?? target.bot.profile.name;
    await recordDeparture(source, botId, person, successor);
    // A call runs in a process of its own, which parking the Bot does not stop.
    await endCallOf(source, botId).catch(() => undefined);
    try {
      await runProfile(source, botId, { op: "park" }, signal);
    } catch (error) {
      await forgetDeparture(db, botId);
      throw error;
    }
    try {
      await leaveCards(source, botId, by.asker).catch(() => undefined);
      return { row: await directoryOf(db).putAway(botId, { name, deletedBy: person }), target };
    } catch (error) {
      await workAgain(source, botId, by.asker);
      throw error;
    }
  });
  if (target.kind === "local") rosterWatch(target.hub).forget(botId);
  // The Bot is gone by now, so a computer that stops answering here changes nothing.
  await homeOf(source, row.installationId)
    .then((home) => reread(source, home))
    .catch(() => undefined);
  profileChanged(source);
  accessChanged(db);
  // What could not be moved at once, the server's own look tries again.
  const moved = await settleDeparture(source, by.actor, botId, successor).catch(() => null);
  return { id: row.id, moved };
}

/** The Bot works in the topic, so it is not deleted now. */
export class TopicAtWork extends Error {
  override name = "TopicAtWork";
}

async function topicChange(
  source: CompanySource,
  botId: string,
  action: { op: "archive"; topic: string; archived: boolean } | { op: "delete"; topic: string },
): Promise<"OK" | "NO_SUCH_TOPIC"> {
  const reply = await runChat(source, botId, { kind: "topic", action });
  if (reply.kind !== "topic" || (reply.result.op !== "archive" && reply.result.op !== "delete"))
    throw new BindingError("mismatch");
  const { outcome } = reply.result;
  if (outcome === "CHAT_BUSY") throw new TopicAtWork(action.topic);
  return outcome;
}

/**
 * Deletes a topic so that it can come back. One nothing was said in goes for good at once and
 * answers null, because there is nothing to restore.
 */
export async function deleteTopic(
  source: CompanySource,
  deletedBy: string,
  botId: string,
  topic: Topic,
): Promise<string | null> {
  const { db } = source;
  if (topic.running) throw new TopicAtWork(topic.id);
  if (topic.messages === 0) {
    await topicChange(source, botId, { op: "delete", topic: topic.id });
    await forgetTopic(db, { botId, topic: topic.id });
    accessChanged(db);
    return null;
  }
  return inTurn(db, async () => {
    // Hermes archives a live one only; an archived one returns to the archive.
    if (!topic.archived) {
      const archive = { op: "archive", topic: topic.id, archived: true } as const;
      if ((await topicChange(source, botId, archive)) === "NO_SUCH_TOPIC")
        throw new NoSuchTopic(topic.id);
    }
    const id = randomUUID();
    await db.insert(trash).values({
      id,
      kind: "topic",
      botId,
      topic: topic.id,
      name: topic.title ?? topic.preview,
      archived: topic.archived,
      deletedBy,
    });
    accessChanged(db);
    return id;
  });
}

type Caller = CompanySource & { access: Access };

/** What was deleted, as the caller may see it: Bots for owners, a topic for whoever could read it. */
export async function listTrash(source: Caller): Promise<TrashItem[]> {
  const { db, access } = source;
  const { person } = access;
  if (!person) return [];
  const rows = await db.select().from(trash).orderBy(desc(trash.deletedAt));
  if (!rows.length) return [];
  const topics = rows.flatMap(({ topic }) => topic ?? []);
  const [shared, own, accounts, { bots }] = await Promise.all([
    readShared(db, topics),
    db
      .select({ session: botConversation.session, botId: botConversation.botId })
      .from(botConversation)
      .where(
        and(
          eq(botConversation.userId, person.id),
          eq(botConversation.main, false),
          inArray(botConversation.session, topics),
        ),
      ),
    db.select({ id: user.id, name: user.name }).from(user),
    companyDirectory(source),
  ]);
  const gone = new Map(
    rows.flatMap((row) => (row.kind === "bot" ? [[row.botId, row] as const] : [])),
  );
  const goesAt = (row: Row) => row.deletedAt.getTime() + KEPT_MS;
  return rows.flatMap((row): TrashItem[] => {
    const { id, kind, botId, topic, name, failure } = row;
    const bot = kind === "topic" ? gone.get(botId) : undefined;
    let mine = access.owner;
    if (topic !== null) {
      const together = shared.get(topic);
      // No right is left on a deleted Bot, so whoever was in the topic is asked instead.
      const reads = together
        ? bot
          ? together.people.some((each) => each.id === person.id)
          : takesPart(access, together)
        : own.some((each) => each.session === topic && each.botId === botId) &&
          (bot !== undefined || access.may(botId, "message"));
      if (!reads) return [];
      mine = !together || together.host === person.id;
    } else if (!access.owner) return [];
    return [
      {
        id,
        kind,
        botId,
        topic,
        name,
        botName:
          kind === "topic"
            ? (bot?.name ?? bots.find((each) => each.id === botId)?.name ?? null)
            : null,
        needsBot: bot !== undefined,
        deletedBy: accounts.find((account) => account.id === row.deletedBy)?.name ?? null,
        deletedAt: row.deletedAt.getTime(),
        // A deleted Bot takes its topics with it, so one of them stays until the Bot goes.
        goesAt: Math.max(goesAt(row), bot ? goesAt(bot) : 0),
        mine,
        failure,
      },
    ];
  });
}

/** The entry when the caller may restore it or delete it for good; one they may not is not there. */
async function requireMine(source: Caller, id: string): Promise<Row> {
  const item = (await listTrash(source)).find((each) => each.id === id);
  if (!item) throw new ORPCError("NOT_FOUND");
  if (!item.mine) throw new ORPCError("FORBIDDEN");
  const [row] = await source.db.select().from(trash).where(eq(trash.id, id));
  if (!row) throw new ORPCError("NOT_FOUND");
  return row;
}

async function restoreBot(source: CompanySource, row: Row, person: string, asker: Asker) {
  const { db } = source;
  const { botId } = row;
  const target = await atDeleted(source, row, { op: "unpark" });
  await directoryOf(db)
    .bringBack(row)
    .catch(async (error: unknown) => {
      await atDeleted(source, row, { op: "park" }).catch(() => undefined);
      throw error;
    });
  const [left] = await db.select().from(botDeparture).where(eq(botDeparture.botId, botId));
  await forgetDeparture(db, botId);
  // It is back by now: what follows only tidies up, and none of it takes the Bot away again.
  await reread(source, target).catch(() => undefined);
  if (target.kind === "local") void rosterWatch(target.hub).created(botId);
  profileChanged(source);
  accessChanged(db);
  if (left?.cardId && !left.successor)
    await moveCard(source, { id: left.cardId, to: "archived" }, person, asker).catch(
      () => undefined,
    );
  await takeCardsBack(source, botId, asker).catch(() => undefined);
  // A budget or a pause it was stopped by still stands.
  await budgetDesk(source)
    .applyNow()
    .catch(() => undefined);
}

/** Brings a deleted Bot or topic back as it was; a Bot's routines return paused. */
export async function restoreTrash(source: Caller, id: string, asker: Asker): Promise<void> {
  const { db } = source;
  const { id: person } = source.access.requirePerson();
  await inTurn(db, async () => {
    const row = await requireMine(source, id);
    if (row.kind === "bot") return restoreBot(source, row, person, asker);
    const { botId, topic } = row;
    if (topic === null) throw new BindingError("mismatch");
    const [bot] = await db
      .select({ id: trash.id })
      .from(trash)
      .where(and(eq(trash.kind, "bot"), eq(trash.botId, botId)));
    if (bot) throw new BotFirst(botId);
    if (!row.archived) {
      const outcome = await topicChange(source, botId, { op: "archive", topic, archived: false });
      if (outcome === "NO_SUCH_TOPIC") throw new NoSuchTopic(topic);
      await markBack(db, { botId, topic });
    }
    await db.delete(trash).where(eq(trash.id, id));
    accessChanged(db);
  });
}

/** Removes what Novogent kept of the Bot once Hermes deleted its profile, its topics included. */
async function forgetBot(source: CompanySource, row: Row): Promise<void> {
  const { db } = source;
  const { botId } = row;
  const topics = await db
    .select({ topic: trash.topic })
    .from(trash)
    .where(and(eq(trash.botId, botId), eq(trash.kind, "topic")));
  for (const { topic } of topics) if (topic) await forgetTopic(db, { botId, topic });
  await db.transaction((tx) => dropVersionsIn(tx, { botId }), { behavior: "immediate" });
  await db.delete(trash).where(eq(trash.botId, botId));
  await db.delete(workHold).where(eq(workHold.botId, botId));
  // Its password went with the profile, and another Bot may now have the address.
  await db.delete(botMailbox).where(eq(botMailbox.botId, botId));
  // They are read on the Bot's page alone, so nobody could open or delete them any more.
  await db.delete(meetingNote).where(eq(meetingNote.botId, botId));
  decisionDesk(source).ruleChanged(await ruleDesk(db).forgetBot(botId));
  profileChanged(source);
}

const isGone = (error: unknown) =>
  error instanceof BindingError && (error.reason === "unknown" || error.reason === "removed");

/** Has Hermes delete it now. One that is not there any more is done; any other failure is thrown. */
async function deleteForGood(source: CompanySource, row: Row): Promise<void> {
  const { db } = source;
  const { botId, topic } = row;
  if (topic === null) {
    await atDeleted(source, row, { op: "delete" }).catch((error: unknown) => {
      if (!isGone(error)) throw error;
    });
    return forgetBot(source, row);
  }
  const [bot] = await db
    .select({ id: trash.id })
    .from(trash)
    .where(and(eq(trash.kind, "bot"), eq(trash.botId, botId)));
  if (bot) throw new BotFirst(botId);
  await topicChange(source, botId, { op: "delete", topic }).catch((error: unknown) => {
    if (!isGone(error)) throw error;
  });
  await forgetTopic(db, { botId, topic });
  await db.delete(trash).where(eq(trash.id, row.id));
  accessChanged(db);
}

const failureOf = (error: unknown): NonNullable<Row["failure"]> => {
  if (error instanceof TopicAtWork) return "busy";
  const away =
    (error instanceof BindingError && error.reason === "unreachable") ||
    (error instanceof ORPCError && error.code === "SERVICE_UNAVAILABLE");
  return away ? "unreachable" : "refused";
};

/** Deletes it for good, or keeps the entry with the reason. Answers whether it is gone. */
async function tryDelete(source: CompanySource, row: Row): Promise<boolean> {
  try {
    await deleteForGood(source, row);
    return true;
  } catch (error) {
    if (error instanceof BotFirst) throw error;
    await source.db
      .update(trash)
      .set({ failure: failureOf(error), triedAt: new Date() })
      .where(eq(trash.id, row.id));
    return false;
  }
}

/** Deletes a deleted Bot or topic for good now, as its person asked. */
export const purgeTrash = (source: Caller, id: string): Promise<boolean> =>
  inTurn(source.db, async () => tryDelete(source, await requireMine(source, id)));

/** Deletes for good what was deleted {@link TRASH_DAYS} days ago; a failed one is tried again hourly. */
export function followTrash(source: CompanySource, log: (line: string) => void) {
  const { db } = source;
  return async () => {
    const now = Date.now();
    const rows = await db.select().from(trash);
    const deleted = new Set(rows.flatMap((row) => (row.kind === "bot" ? [row.botId] : [])));
    for (const row of rows) {
      if (row.deletedAt.getTime() + KEPT_MS > now) continue;
      if ((row.triedAt?.getTime() ?? 0) + AGAIN_MS > now) continue;
      // A topic of a deleted Bot goes with its Bot.
      if (row.kind === "topic" && deleted.has(row.botId)) continue;
      const done = await inTurn(db, async () => {
        const [current] = await db.select().from(trash).where(eq(trash.id, row.id));
        return !current || tryDelete(source, current);
      }).catch(() => false);
      if (!done) log(`company: a deleted ${row.kind} could not be deleted for good yet`);
    }
  };
}

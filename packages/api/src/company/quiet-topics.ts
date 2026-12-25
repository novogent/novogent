import type { Database } from "@novogent/db";
import { carryOn } from "@novogent/db/schema/carry-on";
import { chatWait } from "@novogent/db/schema/chat-waits";
import { colleagueAnswer } from "@novogent/db/schema/colleague-requests";
import { decision } from "@novogent/db/schema/company";
import { botConversation } from "@novogent/db/schema/conversations";
import { laterMessage } from "@novogent/db/schema/later-messages";
import { reminder } from "@novogent/db/schema/reminders";
import { sharedConversation } from "@novogent/db/schema/shared";
import { workPlan } from "@novogent/db/schema/work-plans";
import { and, eq, isNull } from "drizzle-orm";

import { topicView } from "../schemas/topic-id";
import type { Topic } from "../schemas/topics";
import { BindingError } from "./bindings";
import { runChat } from "./chat-dispatch";
import { listTopicRows } from "./conversations";
import { companyDirectory, type CompanySource } from "./installations";
import { markBack, markQuiet, readQuiet } from "./quiet-marks";

// A Bot used every day collects topics nobody returns to. One without a pin and without a message
// for 30 days goes to the archive by itself; nothing of it is deleted, and a message brings it back.

const DAY_MS = 24 * 60 * 60_000;
export const QUIET_DAYS = 30;
const QUIET_MS = QUIET_DAYS * DAY_MS;
const LOOK_EVERY_MS = 60 * 60_000;
/** Archiving may itself touch when a session last moved. */
const SLACK_MS = 60_000;

/** When the topic is quiet: its last message, or when somebody last brought it back. */
const lastMoved = (topic: Topic, backAt: Date | null | undefined): number | null => {
  const at = topic.at ?? topic.startedAt;
  return at === null ? null : Math.max(at, backAt?.getTime() ?? 0);
};

/** The Bot's topics recorded as a person's own or shared; a main chat is none of them. */
async function recorded(db: Database, botId: string): Promise<Set<string>> {
  const [own, shared] = await Promise.all([
    db
      .select({ topic: botConversation.session })
      .from(botConversation)
      .where(and(eq(botConversation.botId, botId), eq(botConversation.main, false))),
    db
      .select({ topic: sharedConversation.id })
      .from(sharedConversation)
      .where(eq(sharedConversation.kind, "topic")),
  ]);
  return new Set([...own, ...shared].map(({ topic }) => topic));
}

/** The Bot's topics where something is still to come: a card, a wait, a message or a reminder. */
async function expecting(db: Database, botId: string): Promise<Set<string>> {
  const [cards, carried, waits, plans, asked, later, reminders] = await Promise.all([
    db
      .select({ topic: decision.topic })
      .from(decision)
      .where(and(eq(decision.botId, botId), eq(decision.status, "pending"))),
    db.select({ topic: carryOn.topic }).from(carryOn).where(eq(carryOn.botId, botId)),
    db
      .select({ topic: chatWait.topic })
      .from(chatWait)
      .where(and(eq(chatWait.botId, botId), isNull(chatWait.endedAt))),
    db
      .select({ topic: workPlan.topic })
      .from(workPlan)
      .where(and(eq(workPlan.botId, botId), isNull(workPlan.told))),
    db
      .select({ topic: colleagueAnswer.topic })
      .from(colleagueAnswer)
      .where(and(eq(colleagueAnswer.botId, botId), eq(colleagueAnswer.state, "accepted"))),
    db.select({ chat: laterMessage.chat }).from(laterMessage).where(isNull(laterMessage.takenAt)),
    db.select({ chat: reminder.chat }).from(reminder).where(isNull(reminder.doneAt)),
  ]);
  const prefix = topicView(botId, "");
  return new Set([
    ...[...cards, ...carried, ...waits, ...plans, ...asked].flatMap(({ topic }) => topic ?? []),
    ...[...later, ...reminders].flatMap(({ chat }) =>
      chat.startsWith(prefix) ? [chat.slice(prefix.length)] : [],
    ),
  ]);
}

async function setArchived(
  source: CompanySource,
  botId: string,
  topic: string,
  archived: boolean,
): Promise<boolean> {
  const reply = await runChat(source, botId, {
    kind: "topic",
    action: { op: "archive", topic, archived },
  });
  if (reply.kind !== "topic" || reply.result.op !== "archive") throw new BindingError("mismatch");
  return reply.result.outcome === "OK";
}

async function lookAt(source: CompanySource, botId: string, now: number): Promise<void> {
  const { db } = source;
  const kept = await readQuiet(db, botId);
  const quiet = (topic: Topic) => {
    const at = lastMoved(topic, kept.get(topic.id)?.backAt);
    return at !== null && !topic.pinned && !topic.running && now - at >= QUIET_MS;
  };
  const rows = (await listTopicRows(source, botId, false)).filter(quiet);
  if (rows.length > 0) {
    const [ours, waiting] = await Promise.all([recorded(db, botId), expecting(db, botId)]);
    for (const { id: topic } of rows)
      if (ours.has(topic) && !waiting.has(topic) && (await setArchived(source, botId, topic, true)))
        await markQuiet(db, { botId, topic }, new Date(now));
  }
  // A Bot that wrote in one by itself has not passed the place where a person's message opens it.
  if (![...kept.values()].some(({ archivedAt }) => archivedAt)) return;
  for (const { id: topic, at } of await listTopicRows(source, botId, true)) {
    const archivedAt = kept.get(topic)?.archivedAt?.getTime();
    if (archivedAt === undefined || at === null || at <= archivedAt + SLACK_MS) continue;
    if (await setArchived(source, botId, topic, false)) await markBack(db, { botId, topic });
  }
}

/** The hourly look for topics that went quiet. A Bot that cannot be reached is looked at next time. */
export function followQuietTopics(source: CompanySource, log: (line: string) => void) {
  let next = 0;
  return async (now = Date.now()) => {
    if (now < next) return;
    next = now + LOOK_EVERY_MS;
    const { bots } = await companyDirectory(source);
    for (const { id } of bots)
      await lookAt(source, id, now).catch((error: unknown) => {
        if (!(error instanceof BindingError))
          log(`company: quiet topics were not looked at (${String(error)})`);
      });
  };
}

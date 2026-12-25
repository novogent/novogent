import type { Database } from "@novogent/db";
import type { WaitCondition } from "@novogent/db/schema/chat-waits";
import { decision } from "@novogent/db/schema/company";
import { pages, teammates } from "@novogent/hermes";
import { eq } from "drizzle-orm";

import { accessFor } from "../access/access";
import { seesCard, seesDecision } from "../access/filters";
import { mayGoOn, startFor } from "../carry-on/start";
import { runTeammateAction } from "../company/ability-dispatch";
import { CardGone } from "../company/board";
import { companyCard } from "../company/company-board";
import { runChat } from "../company/chat-dispatch";
import type { CompanySource } from "../company/installations";
import { inChat } from "../company/shared";
import { dropQuestion } from "../company/turn";
import { workLimitDesk } from "../company/work-limits";
import type { HistoryItem } from "../schemas/chat";
import { TooManyWaits, WaitDesk, type Looked, type TeammateWait, type WaitPlace } from "./desk";

/** The newest rows of a chat that tell what its running or last turn began with. */
const TAIL = 50;

/** What the teammate answered by now; null when the person may no longer write to it. */
async function teammateAnswer(
  source: CompanySource,
  userId: string,
  { botId, topic, delivery }: TeammateWait,
): Promise<teammates.TeammateAnswer | null> {
  if (!(await accessFor(source, userId)).may(botId, "message")) return null;
  const read = await runTeammateAction(source, botId, { op: "relay", delivery, topic });
  if (read.op !== "relay") throw new Error("The teammate's answer was not read");
  return teammates.answerIn(read.receipt);
}

async function look(
  source: CompanySource,
  userId: string,
  condition: Exclude<WaitCondition, { kind: "time" }>,
): Promise<Looked> {
  if (condition.kind === "page") {
    const there = await pages.pageHas(await source.hermes(), condition.url, condition.text);
    return there === !condition.gone ? "met" : "not";
  }
  if (condition.kind === "teammate") {
    const answer = await teammateAnswer(source, userId, condition);
    if (answer?.status === "waiting") return "not";
    // The asked turn is over, so it acts for the person no longer.
    dropQuestion(source.db, condition.delivery.id);
    return answer?.status === "answered" ? "met" : "gone";
  }
  const access = await accessFor(source, userId);
  if (condition.kind === "card") {
    const card = await companyCard(source, condition.cardId).catch((error: unknown) => {
      if (error instanceof CardGone) return null;
      throw error;
    });
    if (!card || !seesCard(access, card)) return "gone";
    return condition.states.includes(card.status) ? "met" : "not";
  }
  const [row] = await source.db
    .select()
    .from(decision)
    .where(eq(decision.id, condition.decisionId));
  if (!row || !seesDecision(access, { ...row, bot: row.botId }, userId)) return "gone";
  if (row.status === "pending") return "not";
  // One that settled by its deadline or a rule was answered by nobody, and nobody will.
  return row.settledByKind === "person" ? "met" : "gone";
}

async function tail(
  source: CompanySource,
  { botId, topic }: WaitPlace,
  cursor: string | null = null,
): Promise<{ items: readonly HistoryItem[]; cursor: string | null }> {
  const action = { op: "history", topic, limit: TAIL, ...(cursor ? { cursor } : {}) } as const;
  const reply = await runChat(source, botId, { kind: "history", action });
  if (reply.kind !== "history" || reply.result.op !== "history")
    throw new Error("The chat's history was not read");
  return { items: reply.result.items, cursor: reply.result.cursor };
}

/** When a person last wrote in the chat. The server's own turns are no person's. */
async function written(source: CompanySource, { botId, topic }: WaitPlace): Promise<number> {
  const action = { op: "asked", topic, asker: null } as const;
  const reply = await runChat(source, botId, { kind: "history", action });
  if (reply.kind !== "history" || reply.result.op !== "asked")
    throw new Error("The chat's messages were not read");
  const { outcome } = reply.result;
  // A topic that is gone ends the wait when it is due, as one its person left does.
  if (outcome === "NO_SUCH_TOPIC") return 0;
  return Math.round((outcome.messages.find(({ at }) => at !== null)?.at ?? 0) * 1000);
}

const waitOf = (item: HistoryItem | undefined) =>
  item?.kind === "message" && item.via === "wait" ? item.wait : undefined;

/** The wait that started the chat's newest turn; null when something else did. */
export async function waitThatBegan(
  source: CompanySource,
  place: WaitPlace,
): Promise<string | null> {
  let cursor: string | null = null;
  // The steps of a long turn fill more than one page.
  do {
    const page = await tail(source, place, cursor);
    const began = page.items.findLast((item) => item.kind === "message" && item.role === "user");
    if (began) return waitOf(began)?.id ?? null;
    cursor = page.cursor;
  } while (cursor);
  return null;
}

/**
 * The Bot's chat its session is, null for its Bot Chat; undefined for a group's seat, a side
 * session, a card's or routine's run or a messaging app, where no wait may go on.
 */
export async function chatOfSession(
  source: CompanySource,
  botId: string,
  session: string | null | undefined,
): Promise<string | null | undefined> {
  if (!session) return undefined;
  const origin = await runTeammateAction(source, botId, { op: "origin", session });
  if (origin.op === "origin" && origin.topic !== null) return origin.topic;
  const main = await runTeammateAction(source, botId, { op: "canonical", session });
  return main.op === "canonical" && main.main ? null : undefined;
}

/**
 * Has a teammate's late answer start one turn in the chat it was asked from, for the person it was
 * asked for. False where it may not: outside their own chat with the Bot, in a turn a wait began, so
 * one message of a person's brings each question's answer back once and no Bots wake each other on
 * and on, and once the Bot waits for as much as it may.
 */
export async function waitForTeammate(
  source: CompanySource,
  { botId, session, userId }: { botId: string; session: string | null; userId: string },
  condition: TeammateWait,
  label: string,
): Promise<boolean> {
  const topic = await chatOfSession(source, botId, session);
  if (topic === undefined) return false;
  const place = { botId, topic };
  const access = await accessFor(source, userId);
  if (!(await inChat(source.db, access, { ...place, userId }))) return false;
  if ((await waitThatBegan(source, place)) !== null) return false;
  try {
    const next =
      "Go on now with what you needed this answer for, by what was said in this chat since you asked, and tell the person the result.";
    await waitDesk(source).set({ ...place, userId }, { condition, label, next });
    return true;
  } catch (error) {
    if (error instanceof TooManyWaits) return false;
    throw error;
  }
}

const desks = new WeakMap<Database, WaitDesk>();

/** The company's one desk; it looks at nothing until the server starts it. */
export function waitDesk(source: CompanySource & { log?: (line: string) => void }): WaitDesk {
  let desk = desks.get(source.db);
  if (!desk) {
    const { db, hermes, installations, log } = source;
    const server: CompanySource = { db, hermes, installations };
    desk = new WaitDesk({
      db,
      look: (userId, condition) => look(server, userId, condition),
      answered: async (userId, condition) => {
        const answer = await teammateAnswer(server, userId, condition);
        return answer?.status === "answered" ? answer.reply : null;
      },
      written: (place) => written(server, place),
      may: (turn) => mayGoOn(server, turn),
      admit: async (botId, id) =>
        (await workLimitDesk(server).admit(botId, {
          turn: `wait:${id}`,
          kind: "wait",
          workId: id,
        })) === null,
      told: async (place, id) =>
        (await tail(server, place)).items.some((item) => waitOf(item)?.id === id),
      send: (turn, text) => startFor(server, turn, text),
      ...(log ? { log } : {}),
    });
    desks.set(db, desk);
  }
  return desk;
}

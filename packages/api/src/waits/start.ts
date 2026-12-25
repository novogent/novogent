import type { Database } from "@novogent/db";
import type { WaitCondition } from "@novogent/db/schema/chat-waits";
import { decision } from "@novogent/db/schema/company";
import { pages } from "@novogent/hermes";
import { eq } from "drizzle-orm";

import { accessFor } from "../access/access";
import { seesCard, seesDecision } from "../access/filters";
import { mayGoOn, sendFor } from "../carry-on/start";
import { CardGone } from "../company/board";
import { companyCard } from "../company/company-board";
import { runChat } from "../company/chat-dispatch";
import type { CompanySource } from "../company/installations";
import type { HistoryItem } from "../schemas/chat";
import { WaitDesk, type Looked, type WaitPlace } from "./desk";

/** The newest rows of a chat that tell what its running or last turn began with. */
const TAIL = 50;

async function look(
  source: CompanySource,
  userId: string,
  condition: Exclude<WaitCondition, { kind: "time" }>,
): Promise<Looked> {
  if (condition.kind === "page") {
    const there = await pages.pageHas(await source.hermes(), condition.url, condition.text);
    return there === !condition.gone ? "met" : "not";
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
): Promise<readonly HistoryItem[]> {
  const action = { op: "history", topic, limit: TAIL } as const;
  const reply = await runChat(source, botId, { kind: "history", action });
  if (reply.kind !== "history" || reply.result.op !== "history")
    throw new Error("The chat's history was not read");
  return reply.result.items;
}

const waitOf = (item: HistoryItem | undefined) =>
  item?.kind === "message" && item.via === "wait" ? item.wait : undefined;

/** Whether the chat's newest turn was started by a wait, which sets no other. */
export async function beganWithWait(source: CompanySource, place: WaitPlace): Promise<boolean> {
  const items = await tail(source, place);
  return Boolean(waitOf(items.findLast((item) => item.kind === "message" && item.role === "user")));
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
      may: (turn) => mayGoOn(server, turn),
      told: async (place, id) =>
        (await tail(server, place)).some((item) => waitOf(item)?.id === id),
      send: (turn, text) => sendFor(server, turn, text),
      ...(log ? { log } : {}),
    });
    desks.set(db, desk);
  }
  return desk;
}

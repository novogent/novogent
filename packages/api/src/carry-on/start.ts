import type { Database } from "@novogent/db";
import { user } from "@novogent/db/schema/auth";
import { eq } from "drizzle-orm";

import { accessFor } from "../access/access";
import { runChat } from "../company/chat-dispatch";
import { requireApart } from "../company/apart";
import { budgetDesk } from "../company/budget";
import { companyBot } from "../company/identity";
import type { CompanySource } from "../company/installations";
import { locateProfile } from "../company/profile-dispatch";
import { inChat } from "../company/shared";
import { connectionLive } from "../live/bot-live";
import { streamFrom } from "../live/stream";
import { sendToChat } from "../live/submit";
import type { ChatEvent } from "../schemas/chat";
import { personId } from "../schemas/person";
import { CarryOnDesk, type ChatPlace, type OwedTurn } from "./desk";
import { endingOf, type Ending } from "./ending";

/** The newest rows of a chat that tell how its last turn ended and what its last step was. */
const TAIL = 20;

async function* follow(
  source: CompanySource,
  { botId, topic }: ChatPlace,
  signal: AbortSignal,
): AsyncGenerator<ChatEvent> {
  const target = await locateProfile(source, botId);
  if (target.kind === "remote") {
    yield* target.home.followChat(target.bot, topic, signal);
    return;
  }
  const bot = companyBot(target.hub, botId);
  const live = connectionLive(target.hub, bot, topic);
  await live.start();
  yield* streamFrom<ChatEvent>(
    (listener) => live.observe(listener),
    AbortSignal.any([signal, bot.retired]),
    live.snapshot(),
  );
}

/** The rights of the person now, not those they had when they wrote the message. */
export async function mayGoOn(
  source: CompanySource,
  turn: OwedTurn,
): Promise<"go" | "held" | "gone"> {
  const { botId, topic, userId } = turn;
  const access = await accessFor(source, userId);
  if (!access.person || !(await inChat(source.db, access, turn))) return "gone";
  if (await budgetDesk(source).isHeld(botId)) return "held";
  await requireApart(source, botId, { asker: userId });
  const target = await locateProfile(source, botId);
  // Asks Hermes something, so a gateway that is still away is found out before anything is sent.
  if (target.kind === "local") await companyBot(target.hub, botId).queueState(topic);
  return "go";
}

async function ending(source: CompanySource, { botId, topic }: ChatPlace): Promise<Ending> {
  const action = { op: "history", topic, limit: TAIL } as const;
  const reply = await runChat(source, botId, { kind: "history", action });
  return reply.kind === "history" && reply.result.op === "history"
    ? endingOf(reply.result.items)
    : { kind: "open" };
}

/** Starts a turn in the chat with the server's words, in the person's name and with their rights. */
async function sendFor(source: CompanySource, turn: OwedTurn, text: string): Promise<void> {
  const { botId, topic, userId } = turn;
  const [person] = await source.db
    .select({ name: user.name })
    .from(user)
    .where(eq(user.id, userId));
  if (!person) throw new Error("The person of this turn has no account");
  const author = { id: personId(userId), name: person.name };
  const target = await locateProfile(source, botId);
  if (target.kind === "remote") {
    await target.home.submit(target.bot, author, text, topic, { answer: true });
    return;
  }
  const live = connectionLive(target.hub, companyBot(target.hub, botId), topic);
  const idle = !live.running;
  if (idle) live.expectTurn(author);
  try {
    await sendToChat(target.hub, { botId, topic }, text, { onBehalfOf: author });
  } catch (error) {
    if (idle) live.expectTurn(null);
    throw error;
  }
}

const desks = new WeakMap<Database, CarryOnDesk>();

/** The company's one desk; it keeps no turn until the server starts it. */
export function carryOnDesk(source: CompanySource): CarryOnDesk {
  let desk = desks.get(source.db);
  if (!desk) {
    const { db, hermes, installations } = source;
    const server: CompanySource = { db, hermes, installations };
    desk = new CarryOnDesk({
      db,
      follow: (chat, signal) => follow(server, chat, signal),
      may: (turn) => mayGoOn(server, turn),
      ending: (chat) => ending(server, chat),
      send: (turn, text) => sendFor(server, turn, text),
    });
    desks.set(db, desk);
  }
  return desk;
}

/**
 * Starts a turn of its own in the chat, as `sendFor` does. One that a usage limit stops or a
 * restart cuts off goes on by itself later, as the answer to a person's message does.
 */
export async function startFor(source: CompanySource, turn: OwedTurn, text: string): Promise<void> {
  await carryOnDesk(source).expects(turn);
  await sendFor(source, turn, text);
}

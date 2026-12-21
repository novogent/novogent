import { teammates } from "@novogent/hermes";
import { z } from "zod";

import { freshBots } from "../bot-record";
import type { Context } from "../context";
import { COMPANY_BOT_ID } from "../schemas/bot-id";
import { ToolRefusal } from "./desk";
import { companyBot, profileName } from "./identity";

/** `ask_teammate`: a question to another Bot, asked from a topic. */
export const teammateArgs = z.object({
  teammate: z.string().trim().min(1).max(80),
  message: z.string().trim().min(1).max(8000),
});
export type TeammateArgs = z.infer<typeof teammateArgs>;

/** How long a topic's turn waits for the reply: under Hermes's 420 s tool deadline, which a
 * plugin tool cannot extend, so the Bot hears "still working" rather than a timeout. */
const ASK_TIMEOUT_MS = 5 * 60_000;

/** Questions one session may put to one teammate within {@link REPEAT_WINDOW_MS}. A card's worker
 * that reported each correction as a new question kept the teammate answering in a loop. */
const REPEAT_LIMIT = 3;
const REPEAT_WINDOW_MS = 30 * 60_000;
const asked = new Map<string, number[]>();

/** Counts this question against the session's recent questions to the same teammate. */
function countAsk(key: string, now: number): boolean {
  const recent = (asked.get(key) ?? []).filter((at) => now - at < REPEAT_WINDOW_MS);
  if (recent.length >= REPEAT_LIMIT) {
    asked.set(key, recent);
    return false;
  }
  asked.set(key, [...recent, now]);
  for (const [other, times] of asked)
    if (times.every((at) => now - at >= REPEAT_WINDOW_MS)) asked.delete(other);
  return true;
}

/**
 * Asks `teammate` in its Bot Chat as `botId` and answers with its reply. The question shows in
 * the teammate's Bot Chat as that Bot's message; the asking topic's turn waits for the reply. In
 * the asking Bot's own Bot Chat, Hermes's `message_agent` does this, so the tool refuses there.
 */
export async function askTeammate(
  hermes: Context["hermes"],
  botId: string,
  args: TeammateArgs,
  session: string | null,
  timeoutMs = ASK_TIMEOUT_MS,
  now = Date.now(),
): Promise<Record<string, unknown>> {
  const hub = await hermes(botId);
  // Bot Mode keeps a Bot's name in its own record, not always in the profile's display name.
  const bots = await freshBots(hub);
  const sender = bots.find((bot) => bot.id === botId);
  if (!sender) throw new ToolRefusal("The asking Bot is no longer available.");
  const wanted = args.teammate.replace(/^@/, "").toLowerCase();
  const handleMatches = bots.filter((bot) => bot.profileName === wanted);
  const matches = COMPANY_BOT_ID.test(wanted)
    ? bots.filter((bot) => bot.id === wanted)
    : args.teammate.startsWith("@") && handleMatches.length
      ? handleMatches
      : bots.filter((bot) => bot.profileName === wanted || bot.name.toLowerCase() === wanted);
  const others = bots
    .filter((bot) => bot.id !== botId)
    .map((bot) =>
      bot.name !== bot.profileName ? `${bot.name} (@${bot.profileName})` : `@${bot.profileName}`,
    );
  const [target] = matches;
  if (!target)
    throw new ToolRefusal(`No teammate named ${args.teammate}. Teammates: ${others.join(", ")}.`);
  if (matches.length > 1)
    throw new ToolRefusal(
      `Several Bots match ${args.teammate}. Use one handle from ${others.join(", ")}.`,
    );
  if (target.id === botId) throw new ToolRefusal("You can't ask yourself; pick a teammate.");
  if (session) {
    const chat = await companyBot(hub, botId).openBotChat();
    if (session === chat.sessionId || session === chat.storedSessionId)
      throw new ToolRefusal("This is your Bot Chat: reach a teammate with message_agent here.");
  }
  if (!countAsk(JSON.stringify([botId, session, target.id]), now))
    throw new ToolRefusal(
      `You already asked ${target.name} ${REPEAT_LIMIT} times from this chat in the last half hour. ` +
        "Put further results or corrections in your own work (on a card, its completion summary) " +
        "and ask again only with a new question.",
    );
  const profile = profileName(hub, botId);
  const handle = sender.name;
  const delivery = {
    id: teammates.deliveryId(),
    message: `Message from ${handle} (@${profile}): ${args.message}`,
    from: { profile, handle },
  };
  const answer = await teammates.askTeammate(
    () => companyBot(hub, target.id).relayDelivery(delivery),
    {
      timeoutMs,
    },
  );
  const name = target.name;
  switch (answer.status) {
    case "answered":
      return { teammate: target.id, reply: answer.reply };
    case "failed":
      throw new ToolRefusal(`${name} could not answer: ${answer.error}`);
    case "waiting":
      return {
        teammate: target.id,
        reply: null,
        message: `${name} is still working on it. Its answer will be in its Bot Chat; carry on without it or ask again later.`,
      };
  }
}

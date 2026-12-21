import { teammateReceipt } from "@novogent/db/schema/installations";
import { relayDigest } from "./teammate-message";
import { teammates } from "@novogent/hermes";
import { z } from "zod";

import { companyDirectory, type CompanySource } from "./installations";
import { runTeammateAction } from "./ability-dispatch";
import { budgetDesk } from "./budget";
import { locateProfile } from "./profile-dispatch";
import { COMPANY_BOT_ID } from "../schemas/bot-id";
import { ToolRefusal } from "./desk";

/** `ask_teammate`: a question from a topic or across installations. */
export const teammateArgs = z.object({
  teammate: z.string().trim().min(1).max(80),
  message: z.string().trim().min(1).max(8000),
});
export type TeammateArgs = z.infer<typeof teammateArgs>;

/** How long a turn waits for the reply: under Hermes's 420 s tool deadline, which a
 * plugin tool cannot extend, so the Bot hears "still working" rather than a timeout. */
const ASK_TIMEOUT_MS = 5 * 60_000;

/** Questions one session may put to one teammate within {@link REPEAT_WINDOW_MS}. A card's worker
 * that reported each correction as a new question kept the teammate answering in a loop. */
const REPEAT_LIMIT = 3;
const REPEAT_WINDOW_MS = 30 * 60_000;
const questions = new WeakMap<CompanySource["db"], Map<string, number[]>>();

/** Counts this question against the session's recent questions to the same teammate. */
function countAsk(db: CompanySource["db"], key: string, now: number): boolean {
  const asked = questions.get(db) ?? new Map<string, number[]>();
  questions.set(db, asked);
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
 * the teammate's Bot Chat as that Bot's message; the asking turn waits for the reply. On
 * one installation Hermes owns delivery from Bot Chat through `message_agent`.
 */
export async function askTeammate(
  source: CompanySource,
  botId: string,
  args: TeammateArgs,
  session: string | null,
  timeoutMs = ASK_TIMEOUT_MS,
  now = Date.now(),
  signal?: AbortSignal,
): Promise<Record<string, unknown>> {
  const { bots, complete } = await companyDirectory(source);
  const sender = bots.find((bot) => bot.id === botId);
  if (!sender) throw new ToolRefusal("The asking Bot is no longer available.");
  const wanted = args.teammate.replace(/^@/, "").toLowerCase();
  if (!complete && !COMPANY_BOT_ID.test(wanted))
    throw new ToolRefusal("The directory is incomplete. Use the teammate's company Bot ID.");
  const handleMatches = bots.filter((bot) => bot.profileName === wanted);
  const matches = COMPANY_BOT_ID.test(wanted)
    ? bots.filter((bot) => bot.id === wanted)
    : args.teammate.startsWith("@") && handleMatches.length
      ? handleMatches
      : bots.filter((bot) => bot.profileName === wanted || bot.name.toLowerCase() === wanted);
  const others = bots
    .filter((bot) => bot.id !== botId)
    .map((bot) =>
      bots.some((other) => other.id !== bot.id && other.profileName === bot.profileName)
        ? `${bot.name} (@${bot.id})`
        : bot.name !== bot.profileName
          ? `${bot.name} (@${bot.profileName})`
          : `@${bot.profileName}`,
    );
  const [target] = matches;
  if (!target)
    throw new ToolRefusal(`No teammate named ${args.teammate}. Teammates: ${others.join(", ")}.`);
  if (matches.length > 1)
    throw new ToolRefusal(
      `Several Bots match ${args.teammate}. Use one handle from ${others.join(", ")}.`,
    );
  if (target.id === botId) throw new ToolRefusal("You can't ask yourself; pick a teammate.");
  const from = await locateProfile(source, botId);
  const to = await locateProfile(source, target.id);
  const across = to.bot.installationId !== from.bot.installationId;
  if (session && !across) {
    const chat = await runTeammateAction(source, botId, { op: "canonical", session }, signal);
    if (chat.op !== "canonical" || chat.main)
      throw new ToolRefusal("This is your Bot Chat: reach a teammate with message_agent here.");
  }
  if (!countAsk(source.db, JSON.stringify([botId, session, target.id]), now))
    throw new ToolRefusal(
      `You already asked ${target.name} ${REPEAT_LIMIT} times from this chat in the last half hour. ` +
        "Put further results or corrections in your own work (on a card, its completion summary) " +
        "and ask again only with a new question.",
    );
  const profile = across ? sender.id : sender.profileName;
  const budget = budgetDesk(source);
  const handle = sender.name;
  const id = teammates.deliveryId();
  const delivery = {
    id,
    message: `Message from ${handle}${across ? ` [${id}]` : ""} (@${profile}): ${args.message}`,
    from: { profile, handle },
  };
  let recorded = false;
  const answer = await teammates.askTeammate(
    async () => {
      signal?.throwIfAborted();
      await Promise.all([from.verify(), to.verify()]);
      if (!(await budget.canStart(botId)) || !(await budget.canStart(target.id)))
        throw new ToolRefusal("This conversation is on hold.");
      if (across && !recorded) {
        await source.db
          .insert(teammateReceipt)
          .values({ digest: relayDigest(sender.id, target.id, delivery.message) })
          .onConflictDoNothing();
        recorded = true;
      }
      const result = await runTeammateAction(source, target.id, { op: "relay", delivery }, signal);
      await from.verify();
      if (result.op !== "relay") throw new ToolRefusal("The teammate did not confirm delivery.");
      return result.receipt;
    },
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

import { createHash } from "node:crypto";

import { teammateReceipt } from "@novogent/db/schema/installations";
import { relayDigest } from "./teammate-message";
import { BotConnection, teammates } from "@novogent/hermes";
import { z } from "zod";

import { companyDirectory, type CompanySource } from "./installations";
import { runTeammateAction } from "./ability-dispatch";
import { requireApart } from "./apart";
import { conversationFor } from "./conversations";
import { budgetDesk } from "./budget";
import { locateProfile } from "./profile-dispatch";
import { COMPANY_BOT_ID } from "../schemas/bot-id";
import { ToolRefusal } from "./desk";
import { shownName } from "./organization";
import { noReach, requireOpenLine } from "./origin";
import { dropQuestion, keepQuestion } from "./turn";
import { askerId, type Asker } from "../access/authority";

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

/** The turn that asks. */
export interface Asking {
  session: string | null;
  /** Hermes's ID of the turn: the same question asked again in it is the same delivery. */
  turn?: string | null | undefined;
  /** The Bots this turn may write to, read again right before the question is sent. */
  reach: () => Promise<ReadonlySet<string>>;
  /** The account the turn acts for: the teammate is asked in that person's own conversation. */
  asker: () => Promise<string | null>;
  /** Who stands behind the teammate's turn, read right before the question is sent. */
  standing: () => Promise<Asker>;
  /** The Bots this turn's own question came through, the first one leading; none without one. */
  line: readonly string[];
  timeoutMs?: number;
  now?: number;
  signal?: AbortSignal;
}

/**
 * Asks `teammate` as `botId` and answers with its reply. The question shows as that Bot's message
 * in the teammate's conversation with the person the turn acts for; the asking turn waits for the
 * reply. Where that is the teammate's Bot Chat, on one installation, Hermes owns delivery from Bot
 * Chat through `message_agent`, except in a turn a teammate asked for: `message_agent` brings its
 * reply only after the turn, too late for the answer the asking Bot waits for.
 */
export async function askTeammate(
  source: CompanySource,
  botId: string,
  args: TeammateArgs,
  asking: Asking,
): Promise<Record<string, unknown>> {
  const { session, turn, reach, asker, standing, line, signal } = asking;
  const { timeoutMs = ASK_TIMEOUT_MS, now = Date.now() } = asking;
  const { bots, complete } = await companyDirectory(source);
  const sender = bots.find((bot) => bot.id === botId);
  if (!sender) throw new ToolRefusal("The asking Bot is no longer available.");
  const may = await reach();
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
    .filter((bot) => bot.id !== botId && may.has(bot.id))
    .map((bot) =>
      bots.some((other) => other.id !== bot.id && other.profileName === bot.profileName)
        ? `${shownName(bot.name)} (@${bot.id})`
        : bot.name !== bot.profileName
          ? `${shownName(bot.name)} (@${bot.profileName})`
          : `@${bot.profileName}`,
    );
  const [target] = matches;
  if (!target) {
    if (others.length === 0) throw noReach(args.teammate);
    throw new ToolRefusal(
      `You may write to no teammate named ${args.teammate}. You may write to ${others.join(", ")}.`,
    );
  }
  if (matches.length > 1)
    throw new ToolRefusal(
      `Several Bots match ${args.teammate}. Use one handle from ${others.join(", ") || "none"}.`,
    );
  if (target.id === botId) throw new ToolRefusal("You can't ask yourself; pick a teammate.");
  if (!may.has(target.id)) throw noReach(args.teammate);
  requireOpenLine(line, target.id, shownName(target.name));
  const from = await locateProfile(source, botId);
  const to = await locateProfile(source, target.id);
  const across = to.bot.installationId !== from.bot.installationId;
  const person = await asker();
  const topic = person ? await conversationFor(source, target.id, person, null) : null;
  if (session && !across && topic === null && line.length === 0) {
    const chat = await runTeammateAction(source, botId, { op: "canonical", session }, signal);
    if (chat.op !== "canonical" || chat.main)
      throw new ToolRefusal("This is your Bot Chat: reach a teammate with message_agent here.");
  }
  if (!countAsk(source.db, JSON.stringify([botId, session, target.id]), now))
    throw new ToolRefusal(
      `You already asked ${shownName(target.name)} ${REPEAT_LIMIT} times from this chat in the last half hour. ` +
        "Put further results or corrections in your own work (on a card, its completion summary) " +
        "and ask again only with a new question.",
    );
  const profile = across ? sender.id : sender.profileName;
  const budget = budgetDesk(source);
  const handle = sender.name;
  const id = turn
    ? createHash("sha256")
        .update(JSON.stringify([botId, session, turn, target.id, args.message]))
        .digest("hex")
        .slice(0, 32)
    : teammates.deliveryId();
  const delivery = {
    id,
    // Cleaned here, where the receipt takes its digest, so it stays the digest of what goes out.
    message: BotConnection.words.relayed(
      `Message from ${handle}${across ? ` [${id}]` : ""} (@${profile}): ${args.message}`,
    ),
    from: { profile, handle },
  };
  let recorded = false;
  let sent = false;
  const answer = await teammates.askTeammate(
    async () => {
      signal?.throwIfAborted();
      await Promise.all([from.verify(), to.verify()]);
      if (!(await budget.canStart(botId)) || !(await budget.canStart(target.id)))
        throw new ToolRefusal("This conversation is on hold.");
      await requireApart(source, target.id, { asker: askerId(await standing()) }).catch(() => {
        throw new ToolRefusal(
          `${shownName(target.name)} can't take a message right now. Carry on without it.`,
        );
      });
      if (across && !recorded) {
        await source.db
          .insert(teammateReceipt)
          .values({ digest: relayDigest(sender.id, target.id, delivery.message) })
          .onConflictDoNothing();
        recorded = true;
      }
      // The later calls of one delivery only read its receipt.
      if (!sent) {
        const behind = await standing();
        if (!(await reach()).has(target.id)) throw noReach(args.teammate);
        // Another computer's word on which question it answers would prove nothing.
        if (behind && !across)
          keepQuestion(source.db, id, {
            bot: target.id,
            standing: behind,
            line: [...line, botId],
          });
      }
      const result = await runTeammateAction(
        source,
        target.id,
        { op: "relay", delivery, topic },
        signal,
      );
      sent = true;
      await from.verify();
      if (result.op !== "relay") throw new ToolRefusal("The teammate did not confirm delivery.");
      return result.receipt;
    },
    {
      timeoutMs,
    },
  );
  // One still at work keeps the person it works for until it is done.
  if (answer.status !== "waiting") dropQuestion(source.db, id);
  const name = shownName(target.name);
  switch (answer.status) {
    case "answered":
      return { teammate: target.id, reply: answer.reply };
    case "failed":
      throw new ToolRefusal(`${name} could not answer: ${answer.error}`);
    case "waiting":
      return {
        teammate: target.id,
        reply: null,
        message: `${name} is still working on it. Its answer will be in its own chat; carry on without it or ask again later.`,
      };
  }
}

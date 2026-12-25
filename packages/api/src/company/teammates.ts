import { createHash } from "node:crypto";

import { teammateReceipt } from "@novogent/db/schema/installations";
import { relayDigest } from "./teammate-message";
import { loadFixedT } from "@novogent/i18n/catalog";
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
import { installationLanguage, personLanguage } from "./person-language";
import { dropQuestion, keepQuestion } from "./turn";
import { askerId, type Asker } from "../access/authority";
import type { Context } from "../context";
import type { TeammateWait } from "../waits/desk";
import { waitDesk, waitForTeammate } from "../waits/start";

/** `ask_teammate`: a question from a topic or across installations. */
export const teammateArgs = z.object({
  teammate: z.string().trim().min(1).max(80),
  message: z.string().trim().min(1).max(8000),
});
export type TeammateArgs = z.infer<typeof teammateArgs>;

/** How long a turn waits for the reply: under Hermes's 420 s tool deadline, which a
 * plugin tool cannot extend, so the Bot hears "still working" rather than a timeout. The answer
 * then starts a turn of its own where a wait may (`waitForTeammate`). */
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
  /**
   * Whether a person's own message started the turn, read when the wait would be set. No other turn
   * is woken by a later answer: a run, or one that a finished card or a teammate began.
   */
  byPerson?: () => Promise<boolean>;
  timeoutMs?: number;
  now?: number;
  signal?: AbortSignal;
}

/**
 * Asks `teammate` as `botId` and answers with its reply. The question shows as that Bot's message
 * in the teammate's conversation with the person the turn acts for; the asking turn waits for the
 * reply for five minutes, and a later one starts a turn in the chat it was asked from. Where that
 * is the teammate's Bot Chat, on one installation, Hermes owns delivery from Bot Chat through
 * `message_agent`, except in a turn a teammate asked for: `message_agent` brings its reply only
 * after the turn, too late for the answer the asking Bot waits for.
 */
export async function askTeammate(
  source: CompanySource & Pick<Context, "installation">,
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
  const wait: TeammateWait = { kind: "teammate", botId: target.id, topic, delivery };
  const name = shownName(target.name);
  // Asked again after its wait was set, the same question already has a turn to come.
  const kept = (await waitDesk(source).open()).some(
    ({ condition }) => condition.kind === "teammate" && condition.delivery.id === id,
  );
  if (kept) return stillWorking(target.id, name, "comes");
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
  switch (answer.status) {
    case "answered":
      return { teammate: target.id, reply: answer.reply };
    case "failed":
      throw new ToolRefusal(`${name} could not answer: ${answer.error}`);
    case "waiting": {
      const behind = await standing();
      // Only a person's own words bring a later turn, so Bots cannot wake each other on and on.
      const comes =
        typeof behind === "string" &&
        line.length === 0 &&
        (await asking.byPerson?.()) === true &&
        (await answerLabel(source, behind, name)
          .then((label) => waitForTeammate(source, { botId, session, userId: behind }, wait, label))
          // The question is on its way whatever fails here, so the Bot hears that it is.
          .catch(() => false));
      return stillWorking(target.id, name, comes ? "comes" : turn ? "again" : "stays");
    }
  }
}

/** What the chat says the Bot waits for, in the language of the person there. */
async function answerLabel(
  source: CompanySource & Pick<Context, "installation">,
  userId: string,
  name: string,
): Promise<string> {
  const language = await personLanguage(
    source.db,
    userId,
    installationLanguage(source.installation),
  );
  const { t } = await loadFixedT(language);
  return t("chat.waits.teammate", { name });
}

/**
 * What a turn hears of a teammate that is not done: that the answer `comes` by itself, that asking
 * `again` in this turn waits on for the same answer, or that it `stays` in the teammate's own chat.
 */
function stillWorking(teammate: string, name: string, then: "comes" | "again" | "stays") {
  const what = {
    comes:
      "Its answer starts a turn of yours in this chat by itself, so do not ask again and set no wait for it. Do what works without it, then finish and tell the person what you still wait for.",
    again:
      "Its answer starts no turn of yours. Call ask_teammate again in this turn with exactly the same words to wait on for it, or carry on without it and say what is missing.",
    stays: "Its answer will be in its own chat. Carry on without it and say what is missing.",
  };
  return { teammate, reply: null, message: `${name} is still working on it. ${what[then]}` };
}

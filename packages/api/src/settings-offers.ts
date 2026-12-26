import { BotConnection } from "@novogent/hermes";
import { call, ORPCError } from "@orpc/server";
import { z } from "zod";

import { accessOf } from "./access/access";
import {
  cardRevision,
  consumeRevision,
  requestKey,
  requestState,
  storedCall,
  type RequestChat,
  type SignedInContext,
} from "./request-card";
import { offerMark } from "./company/decision-mark";
import { markRecord, readRecord } from "./company/onboarding-record";
import { shownName } from "./company/organization";
import type { Person } from "./context";
import { offerAnswerOf } from "./live/mapping";
import { appRouter } from "./routers";
import type { AnswerStyle } from "./schemas/bots";
import type { OperatingPolicy } from "./schemas/company";
import {
  OPEN_ANSWERS,
  settingChoicesSchema,
  type OfferAnswer,
  type OfferedSetting,
  type OfferOutcome,
  type SettingChoice,
  type SettingsOffer,
} from "./schemas/settings-offers";

// The settings a Bot offers on one card with `offer_settings`. A person applies them from their own
// device with their own rights: a Bot may not loosen what the operating policy leaves to a person,
// and a turn nobody started changes nothing, so the Bot suggests and never writes them itself.

export const offerSettingsArgs = z.object({
  settings: settingChoicesSchema,
  reason: z.string().trim().min(1).max(300),
});

/** The settings of the Bot itself; every other one is the workspace's, and so an owner's. */
const OWN: ReadonlySet<OfferedSetting> = new Set(["answerLength", "answerTone"]);

/** A Bot's offer: checked by its schema, and answered at once; the card shows where the call sits. */
export function offerSettings(
  caller: { person: Person | null },
  { settings }: z.infer<typeof offerSettingsArgs>,
): Record<string, unknown> {
  const { person } = caller;
  const owners = settings.some(({ setting }) => !OWN.has(setting));
  const who = !person
    ? "whoever opens this chat in Novogent (in a card's or a routine's own run nobody sees the card)"
    : owners && person.superadmin !== true
      ? `an owner of the installation (${shownName(person.name)} is not one, so tell them an owner answers it in this chat)`
      : shownName(person.name);
  return {
    asked: true,
    message:
      `Offered. A card in this chat shows ${who} each setting with your suggestion chosen. They ` +
      "change what they like and apply it, or decline, and you are told here what they chose. " +
      "Nothing has changed yet. End your turn with one or two sentences, without listing the " +
      "settings again.",
  };
}

const storedOffer = (chat: RequestChat, callId: string) =>
  storedCall(chat, callId, "offer_settings", offerSettingsArgs, offerAnswerOf);

type StoredOffer = NonNullable<Awaited<ReturnType<typeof storedOffer>>>;

/** How the offer was answered, also while Hermes has not stored the turn that tells it. */
function answerTo(
  chat: RequestChat,
  callId: string,
  stored: StoredOffer,
): OfferAnswer["outcome"] | null {
  const { offers } = requestState(chat);
  const key = requestKey(chat, callId, stored);
  if (stored.answer) offers.delete(key);
  return stored.answer?.outcome ?? offers.get(key) ?? null;
}

async function mayAnswer(
  context: SignedInContext,
  botId: string,
  choices: readonly SettingChoice[],
): Promise<boolean> {
  const access = await accessOf(context);
  if (!access) return false;
  return choices.every(({ setting }) =>
    OWN.has(setting) ? access.may(botId, "manage") : access.owner,
  );
}

const styleOf = async (context: SignedInContext, botId: string) =>
  (await call(appRouter.botAdmin.get, { botId }, { context })).answerStyle;

/** The settings of `choices` as they stand. */
async function standing(
  context: SignedInContext,
  botId: string,
  choices: readonly SettingChoice[],
): Promise<SettingChoice[]> {
  const [style, view] = await Promise.all([
    choices.some(({ setting }) => OWN.has(setting)) ? styleOf(context, botId) : null,
    call(appRouter.company.policy, undefined, { context }),
  ]);
  const { policy } = view;
  return choices.map(({ setting }): SettingChoice => {
    switch (setting) {
      case "answerLength":
        return { setting, value: style?.length ?? OPEN_ANSWERS };
      case "answerTone":
        return { setting, value: style?.tone ?? OPEN_ANSWERS };
      case "advice":
        return { setting, value: policy.advice };
      case "spendLimit":
        return { setting, value: policy.spendLimitCents / 100 };
      case "holdSends":
        return { setting, value: policy.holdSends };
    }
  });
}

/** An offer as its card shows it to the caller. */
export async function readOffer(
  context: SignedInContext,
  chat: RequestChat,
  { botId, callId }: { botId: string; callId: string },
): Promise<SettingsOffer> {
  const stored = await storedOffer(chat, callId);
  if (!stored) return { state: "missing" };
  const outcome = answerTo(chat, callId, stored);
  if (outcome) return { state: "answered", outcome };
  const { settings, reason } = stored.args;
  const allowed = await mayAnswer(context, botId, settings);
  return {
    state: "waiting",
    revision: cardRevision(chat, callId, stored, context.session.user),
    reason,
    suggested: settings,
    current: allowed ? await standing(context, botId, settings) : [],
    allowed,
  };
}

/** Writes the choices through the procedures their own pages use, each owner's rules included. */
async function apply(
  context: SignedInContext,
  botId: string,
  choices: readonly SettingChoice[],
): Promise<void> {
  const style: Partial<AnswerStyle> = {};
  const policy: Partial<OperatingPolicy> = {};
  for (const choice of choices)
    switch (choice.setting) {
      case "answerLength":
        style.length = choice.value === OPEN_ANSWERS ? null : choice.value;
        break;
      case "answerTone":
        style.tone = choice.value === OPEN_ANSWERS ? null : choice.value;
        break;
      case "advice":
        policy.advice = choice.value;
        break;
      case "spendLimit":
        policy.spendLimitCents = Math.round(choice.value * 100);
        break;
      case "holdSends":
        policy.holdSends = choice.value;
        break;
    }
  if (Object.keys(policy).length > 0) {
    const view = await call(appRouter.company.policy, undefined, { context });
    await call(
      appRouter.company.setPolicy,
      { policy: { ...view.policy, ...policy }, updatedAt: view.updatedAt },
      { context },
    );
  }
  if (Object.keys(style).length > 0) {
    const answerStyle = { ...(await styleOf(context, botId)), ...style };
    await call(appRouter.botAdmin.setAnswerStyle, { botId, answerStyle }, { context });
  }
}

const wordOf = ({ setting, value }: SettingChoice) =>
  setting === "spendLimit" ? `${setting}: $${value}` : `${setting}: ${String(value)}`;

function toldOf(by: string, suggested: readonly SettingChoice[], answer: OfferAnswer): string {
  if (answer.outcome === "declined")
    return `${by} declined the settings you offered, so everything stays as it was. Do not offer them again unless they ask. Carry on.`;
  const offered = new Map(suggested.map(({ setting, value }) => [setting, value]));
  const changed = answer.choices.filter(({ setting, value }) => offered.get(setting) !== value);
  return [
    `${by} applied these settings on their own device: ${answer.choices.map(wordOf).join("; ")}. They hold from now on.`,
    ...(changed.length > 0
      ? [`They chose differently from you for ${changed.map(({ setting }) => setting).join(", ")}.`]
      : []),
    "Confirm it in half a sentence and carry on with what comes next.",
  ].join(" ");
}

/**
 * A person's answer to an offer: applies their choices, or records that they declined. The offer
 * comes from the chat's stored rows, never from the client. The Bot is told in a turn written in the
 * person's name, which the chat shows as an event. An owner's answer to the Bot that leads their
 * setup settles its settings step.
 */
export async function answerOffer(
  context: SignedInContext,
  chat: RequestChat,
  input: {
    botId: string;
    callId: string;
    revision: string;
    choices: SettingChoice[] | null;
  },
): Promise<OfferOutcome> {
  const { botId, callId, choices } = input;
  const { sending, offers } = requestState(chat, context);
  const held = requestKey(chat, callId);
  if (sending.has(held))
    throw new ORPCError("CONFLICT", { message: "Another answer is being saved." });
  sending.add(held);
  try {
    const stored = await storedOffer(chat, callId);
    if (!stored) throw new ORPCError("NOT_FOUND", { message: "This chat holds no such offer." });
    const earlier = answerTo(chat, callId, stored);
    if (earlier) return { outcome: earlier };
    const { settings } = stored.args;
    const named = new Set(settings.map(({ setting }) => setting));
    if (
      choices &&
      (choices.length !== named.size || choices.some(({ setting }) => !named.has(setting)))
    )
      throw new ORPCError("BAD_REQUEST", {
        message: "The choices are not the settings this card offers.",
      });
    if (!(await mayAnswer(context, botId, settings))) return { outcome: "forbidden" };
    const person = context.session.user;
    consumeRevision(chat, callId, stored, person, input.revision);
    if (choices) {
      try {
        await apply(context, botId, choices);
      } catch (error) {
        // Each write is repeatable, so the open card saves what is left with the next press.
        if (error instanceof ORPCError) return { outcome: "failed" };
        throw error;
      }
    }
    const outcome = choices ? "applied" : "declined";
    offers.set(requestKey(chat, callId, stored), outcome);
    const setup = person.superadmin === true ? await readRecord(context.db) : null;
    if (setup?.botId === botId)
      await markRecord(context.db, person.id, "preferences", choices ? "done" : "skipped");
    const answer: OfferAnswer = { call: callId, outcome, choices: choices ?? [] };
    await chat.tell(
      `${offerMark({ ...answer, by: BotConnection.words.name(person.name) })}\n` +
        toldOf(shownName(person.name), settings, answer),
    );
    return { outcome };
  } finally {
    sending.delete(held);
  }
}

import { z } from "zod";

import { ANSWER_LENGTHS, ANSWER_TONES } from "./bots.ts";
import { adviceSchema } from "./company.ts";
import { cardAnswerInputSchema } from "./secret-requests.ts";

// A Bot offers settings with its `offer_settings` tool: the chat shows one card where the call was
// made, with the Bot's suggestion chosen for each, and the person applies, changes or declines them
// from their own device with their own rights. The offer itself is the tool call Hermes keeps in the chat.

/** The way of answering nobody chose: the Bot's instructions and the question decide. */
export const OPEN_ANSWERS = "open";

/** Each setting a card can hold, with its value. The spending limit is in US dollars. */
export const settingChoiceSchema = z.discriminatedUnion("setting", [
  z.strictObject({
    setting: z.literal("answerLength"),
    value: z.enum([OPEN_ANSWERS, ...ANSWER_LENGTHS]),
  }),
  z.strictObject({
    setting: z.literal("answerTone"),
    value: z.enum([OPEN_ANSWERS, ...ANSWER_TONES]),
  }),
  z.strictObject({ setting: z.literal("advice"), value: adviceSchema }),
  z.strictObject({ setting: z.literal("spendLimit"), value: z.number().min(0).max(999_999.99) }),
  z.strictObject({ setting: z.literal("holdSends"), value: z.boolean() }),
]);
export type SettingChoice = z.infer<typeof settingChoiceSchema>;
export type OfferedSetting = SettingChoice["setting"];

/** The settings of one card, each named once. */
export const settingChoicesSchema = z
  .array(settingChoiceSchema)
  .min(1)
  .max(settingChoiceSchema.options.length)
  .refine((choices) => new Set(choices.map(({ setting }) => setting)).size === choices.length, {
    message: "name each setting once",
  });

/** How a person answered an offer, as the chat's event tells it and the card reads it back. */
export const offerAnswerSchema = z.object({
  call: z.string(),
  outcome: z.enum(["applied", "declined"]),
  /** What was applied; empty when the person declined. */
  choices: z.array(settingChoiceSchema),
});
export type OfferAnswer = z.infer<typeof offerAnswerSchema>;

/**
 * An offer as its card shows it. `missing`: the chat does not hold the call (yet: Hermes stores a
 * turn's calls as it goes). `waiting` carries what the Bot suggests, what stands now and whether
 * this person may change all of it.
 */
export const settingsOfferSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("missing") }),
  z.object({
    state: z.literal("waiting"),
    revision: cardAnswerInputSchema.shape.revision,
    /** The Bot's line on why it suggests them. */
    reason: z.string(),
    suggested: z.array(settingChoiceSchema),
    /** The same settings as they stand; empty for a person who may not change them. */
    current: z.array(settingChoiceSchema),
    allowed: z.boolean(),
  }),
  z.object({ state: z.literal("answered"), outcome: offerAnswerSchema.shape.outcome }),
]);
export type SettingsOffer = z.infer<typeof settingsOfferSchema>;

export const answerOfferInputSchema = cardAnswerInputSchema.extend({
  /** A value for every setting of the card, or null when the person declines the offer. */
  choices: settingChoicesSchema.nullable(),
});

/**
 * What an answer did. `applied` and `declined` also stand for an earlier answer. `failed`: some
 * setting was not saved and the card stays open. `forbidden`: this person may not change them.
 */
export const offerOutcomeSchema = z.object({
  outcome: z.enum(["applied", "declined", "failed", "forbidden"]),
});
export type OfferOutcome = z.infer<typeof offerOutcomeSchema>;

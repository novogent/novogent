import { cardAnswerInputSchema } from "./secret-requests.ts";
import { z } from "zod";

import { botIdSchema } from "./bots.ts";

import {
  channelIdSchema,
  TELEGRAM_START_ERRORS,
  telegramSetupSchema,
  whatsAppLinkSchema,
  whatsAppModeSchema,
  type TelegramSetup,
  type WhatsAppLink,
} from "./messaging.ts";

// A Bot asks a person to scan a code with their phone with its `request_scan` tool: linking
// WhatsApp to a Bot, or making a Bot its own Telegram bot. The chat shows a card where the call was
// made; the card starts the link with the person's own sign-in and reads the code live, so the code
// never reaches the Bot. The request itself is the tool call Hermes keeps in the chat.

/**
 * Every action that shows a code to scan, and so every action a scan card starts. A card names its
 * action in the app's own words (`asks.scan.for` in the translations); a test keeps this list to the
 * catalog's actions whose output carries a code.
 */
export const SCAN_ACTIONS = ["messaging.telegramStart", "messaging.whatsAppStart"] as const;
export const scanActionSchema = z.enum(SCAN_ACTIONS);
export type ScanAction = z.infer<typeof scanActionSchema>;

/** The messaging app each action links. */
export const SCAN_APPS = {
  "messaging.telegramStart": "telegram",
  "messaging.whatsAppStart": "whatsapp",
} as const satisfies Record<ScanAction, z.infer<typeof channelIdSchema>>;

/**
 * Why a link did not finish, in the link's own terms: WhatsApp's, Telegram's, or why Telegram's
 * setup did not start.
 */
export const scanFailureSchema = z.union([
  whatsAppLinkSchema.shape.failure.unwrap(),
  telegramSetupSchema.shape.failure.unwrap(),
  z.enum(TELEGRAM_START_ERRORS),
]);
export type ScanFailure = z.infer<typeof scanFailureSchema>;

/**
 * How a link a scan card started ended, as the chat's event tells it and the card reads it back:
 * the request by its tool call's id, the app, and the account it reached. Never a code.
 */
export const scanEndSchema = z.object({
  call: z.string(),
  app: channelIdSchema,
  outcome: z.enum(["done", "expired", "failed"]),
  /** WhatsApp: the account linked. */
  account: whatsAppLinkSchema.shape.account,
  /** Telegram: the bot's @username, without the @. */
  username: z.string().nullable(),
  failure: scanFailureSchema.nullable(),
});
export type ScanEnd = z.infer<typeof scanEndSchema>;

/**
 * A request as its card shows it. `missing`: the chat does not hold the call (yet: Hermes stores a
 * turn's calls as it goes). `open` says what the card links, for which Bot, whether this person may
 * start it (an owner's action takes an owner), whether this server follows a link the card started,
 * and how the last one ended. The code itself is read live from `messaging.setups`.
 */
export const scanRequestSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("missing") }),
  z.object({
    state: z.literal("open"),
    revision: cardAnswerInputSchema.shape.revision,
    action: scanActionSchema,
    /** The messaging app the action links. */
    app: channelIdSchema,
    /** The Bot the link is for. */
    botId: botIdSchema,
    /** WhatsApp: which kind of number; null for Telegram. */
    mode: whatsAppModeSchema.nullable(),
    /** The Bot's line on what the link is for. */
    reason: z.string(),
    allowed: z.boolean(),
    following: z.boolean(),
    /** How the last link the card started ended; null while none did or one runs. */
    ended: scanEndSchema.nullable(),
  }),
]);
export type ScanRequest = z.infer<typeof scanRequestSchema>;

/**
 * What pressing a card's button did. `started`: the link runs and this server follows it (the card
 * reads the code from `messaging.setups`); `ended`: it ended at once (the card reads how from
 * `scans.request`); `forbidden`: the action takes an owner.
 */
export const scanStartSchema = z.object({ outcome: z.enum(["started", "ended", "forbidden"]) });
export type ScanStart = z.infer<typeof scanStartSchema>;

/** A link as the server reads it while it follows one: the setup's phase and what it reached. */
export interface ScanLink {
  phase: WhatsAppLink["phase"] | TelegramSetup["phase"];
  account: ScanEnd["account"];
  username: string | null;
  failure: ScanFailure | null;
}

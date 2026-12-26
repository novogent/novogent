import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { secret } from "./secret.ts";
import { topicIdSchema } from "./topics.ts";

// A Bot asks a person for a secret with its `request_secret` tool; the chat shows a card where the
// call was made, and the person's own device sends what they type. The request itself is the tool
// call Hermes keeps in the chat, named by its call id.

/** A secret field of an action's input, by its dotted path: `value`, `item.password`. */
export const secretFieldSchema = z
  .string()
  .regex(/^[A-Za-z_][A-Za-z0-9_]{0,127}(\.[A-Za-z_][A-Za-z0-9_]{0,127}){0,5}$/);

/** Hermes's id for a tool call, as the chat's step carries it. */
const secretCallIdSchema = z.string().regex(/^[^\s[\]]{1,200}$/);

/** The most fields one request asks for. */
export const SECRET_FIELDS_MAX = 8;

/** One value the card asks for: its field, and the words the Bot put over it. */
export const secretAskedFieldSchema = z.object({
  name: secretFieldSchema,
  label: z.string().trim().min(1).max(80),
});
export type SecretAskedField = z.infer<typeof secretAskedFieldSchema>;

/**
 * The request a card stands for: a chat of a Bot and the tool call made in it. A request for a
 * secret and a request to scan a code are both named so.
 */
export const requestCallInputSchema = z.object({
  botId: botIdSchema,
  /** The topic the call was made in; the Bot Chat when absent or null. */
  topic: topicIdSchema.nullish(),
  callId: secretCallIdSchema,
});

/** Only a response to the exact card this person read may run its stored action. */
export const cardAnswerInputSchema = requestCallInputSchema.extend({ revision: z.uuid() });

/**
 * Every action whose input has a secret field, and so every action a card can take a value for. A
 * card names its action in the app's own words (`asks.request.for` in the translations), which the
 * Bot cannot write; a test keeps this list to the catalog, and the clients' types keep a line to
 * each name.
 */
export const SECRET_ACTIONS = [
  "abilities.savePluginKey",
  "abilities.setUpTool",
  "accounts.addKey",
  "accounts.probeServer",
  "accounts.saveServer",
  "accounts.signInSubmit",
  "backups.restore",
  "backups.setS3",
  "computer.answerSetup",
  "connections.addByAddress",
  "mail.setUp",
  "memory.addLinkedSpace",
  "memory.connect",
  "messaging.savePlatform",
  "messaging.telegramLink",
  "passwords.add",
  "passwords.addKey",
  "passwords.replaceKey",
  "passwords.unlock",
  "remoteAccess.change",
  "routines.saveHook",
  "voice.choose",
] as const;
export const secretActionSchema = z.enum(SECRET_ACTIONS);
export type SecretAction = z.infer<typeof secretActionSchema>;

/**
 * A request as its card shows it. `missing`: the chat does not hold the call (yet: Hermes stores a
 * turn's calls as it goes). `waiting` carries what to ask and whether this person may answer: an
 * owner's action takes its value from an owner only. `action` and `hosts` are read by the server
 * from the call, so the card says what the value is for and where it goes in words that are not
 * the Bot's.
 */
export const secretRequestSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("missing") }),
  z.object({
    state: z.literal("waiting"),
    revision: cardAnswerInputSchema.shape.revision,
    action: secretActionSchema,
    /** The host of each address the rest of the action's input carries, none when it has no address. */
    hosts: z.array(z.string()),
    /** The Bot's line on what the value is for and where to find it. */
    reason: z.string(),
    fields: z.array(secretAskedFieldSchema),
    allowed: z.boolean(),
    /** The action did not take the last answer given here. */
    refused: z.boolean(),
  }),
  z.object({ state: z.literal("answered") }),
]);
export type SecretRequest = z.infer<typeof secretRequestSchema>;

export const secretSubmitInputSchema = cardAnswerInputSchema.extend({
  /** What the person typed, by the field it fills; every field the card asked for. */
  values: z
    .record(secretFieldSchema, secret(z.string().min(1).max(8192)))
    .refine((values) => Object.keys(values).length <= SECRET_FIELDS_MAX),
});

/**
 * How a person's answer went. `done`: the action ran with it. `refused`: the action did not take
 * it and the card stays open; why goes to the Bot, which explains it in the person's language.
 * `answered`: someone gave it already. `forbidden`: the action is an owner's and this person is
 * not one.
 */
export const secretOutcomeSchema = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("done") }),
  z.object({ outcome: z.literal("refused") }),
  z.object({ outcome: z.literal("answered") }),
  z.object({ outcome: z.literal("forbidden") }),
]);
export type SecretOutcome = z.infer<typeof secretOutcomeSchema>;

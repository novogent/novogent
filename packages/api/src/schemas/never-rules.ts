import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { connectionNameSchema, connectionToolNameSchema } from "./connections.ts";

// What Bots never do, whatever they read or decide (ADR-024): one action, or one recipient.

export const NEVER_RULES_MAX = 100;
export const NEVER_ADDRESSES_MAX = 50;

// The letters `EMAIL` of hermes-plugin/sources.py reads, so a rule never holds an address it misses.
const DOMAIN = "(?:[\\p{L}\\p{N}_-]{1,63}\\.){1,8}\\p{L}{2,24}";
const MAIL = new RegExp(`^[\\p{L}\\p{N}_.+-]{1,64}@${DOMAIN}$`, "u");
const HOST = new RegExp(`^@?${DOMAIN}$`, "u");

/**
 * An address as the rules keep it: a mail address in small letters, a domain as `@domain`, or a
 * telephone number as `+digits`. Null when it is none of these.
 */
export function cleanAddress(text: string): string | null {
  const typed = (/<([^<>]+)>\s*$/.exec(text)?.[1] ?? text).trim().toLowerCase();
  if (MAIL.test(typed)) return typed;
  if (HOST.test(typed)) return typed.startsWith("@") ? typed : `@${typed}`;
  if (!/^\+?[\d\s().-]+$/.test(typed)) return null;
  const digits = typed.replace(/\D/g, "").replace(/^00/, "");
  return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
}

export const neverWhatSchema = z.enum(["send", "remove", "tool"]);
export type NeverWhat = z.infer<typeof neverWhatSchema>;
export const neverToSchema = z.enum(["anyone", "these", "others"]);
export type NeverTo = z.infer<typeof neverToSchema>;

const values = z.object({
  bots: z
    .array(botIdSchema)
    .min(1)
    .max(200)
    .nullable()
    .describe("The company IDs of the Bots it is for; null for every Bot"),
  what: neverWhatSchema.describe(
    "send: any message to somebody outside; remove: everything that deletes; tool: one named tool",
  ),
  connection: connectionNameSchema
    .nullable()
    .describe("One connection or everyday app by its name; null for every one"),
  tool: connectionToolNameSchema
    .nullable()
    .describe("The tool as connections.tools names it, only for `tool`"),
  to: neverToSchema.describe(
    "anyone; these: never to `addresses`; others: never to anybody but `addresses`",
  ),
  addresses: z
    .array(z.string().trim().min(1).max(254))
    .max(NEVER_ADDRESSES_MAX)
    .describe("Mail addresses, domains such as @example.com, or whole telephone numbers"),
});

export const neverRuleValuesSchema = values
  .refine(({ what, connection, tool }) => (what === "tool") === (tool !== null && !!connection), {
    path: ["tool"],
    message: "Only a rule on one tool names it, with its connection",
  })
  .refine(({ what, to }) => what !== "remove" || to === "anyone", {
    path: ["to"],
    message: "Deleting reaches nobody, so this rule takes no recipient",
  })
  .refine(({ to, addresses }) => (to === "anyone") === (addresses.length === 0), {
    path: ["addresses"],
    message: "Name the addresses, or nobody when the rule is for anyone",
  })
  .refine(({ addresses }) => addresses.every((address) => cleanAddress(address) !== null), {
    path: ["addresses"],
    message: "Each one is a mail address, a domain or a whole telephone number",
  });
export type NeverRuleValues = z.infer<typeof neverRuleValuesSchema>;

export const neverRuleIdSchema = z.string().min(1).max(64);

export const neverRuleSchema = values.extend({
  id: neverRuleIdSchema,
  createdAt: z.number(),
  /** Who added it, by name; null for a Bot or somebody who is gone. */
  createdBy: z.string().nullable(),
});
export type NeverRule = z.infer<typeof neverRuleSchema>;

export const neverRulesSchema = z.object({ rules: z.array(neverRuleSchema) });

/** `holds` is false when the Bots' computer did not take the change yet; it does by itself later. */
export const neverChangedSchema = neverRulesSchema.extend({ holds: z.boolean() });

export const neverExampleSchema = z.object({
  bot: botIdSchema,
  what: neverWhatSchema,
  connection: connectionNameSchema.nullable(),
  tool: connectionToolNameSchema.nullable(),
  to: z.string().trim().max(500).describe("Whom the call would reach, as a Bot would write it"),
});
export type NeverExample = z.infer<typeof neverExampleSchema>;

/** What the check answered; `rule` is null when the call goes through. */
export const neverTriedSchema = z.object({
  refused: z.boolean(),
  rule: neverRuleIdSchema.nullable(),
});

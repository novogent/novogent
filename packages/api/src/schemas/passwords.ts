import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { ownKey, secret } from "./secret.ts";

/** A saved login, card or address as the list shows it: never a secret. */
export const passwordItemSchema = z.object({
  id: z.string().min(1).max(200),
  kind: z.enum(["login", "card", "address"]),
  label: z.string(),
  /** The one site it is filled on, `https://example.com`. */
  site: z.string().nullable(),
  /** A login's email, phone or username, which the Bot may see and type. */
  identifier: z.string().nullable(),
  hasCode: z.boolean(),
  createdAt: z.string().nullable(),
  /** `own`: in this Bot's vault (removable here); otherwise the password manager it comes from. */
  source: z.string(),
});
export type PasswordItem = z.infer<typeof passwordItemSchema>;

export const passwordSourceSchema = z.object({
  name: z.string(),
  displayName: z.string(),
  enabled: z.boolean(),
  needsUnlock: z.boolean(),
  unlocked: z.boolean(),
  installed: z.boolean(),
});
export type PasswordSource = z.infer<typeof passwordSourceSchema>;

export const passwordsOverviewSchema = z.discriminatedUnion("available", [
  z.object({
    available: z.literal(true),
    items: z.array(passwordItemSchema),
    sources: z.array(passwordSourceSchema),
  }),
  /** This Hermes answers no vault methods. */
  z.object({ available: z.literal(false) }),
]);
export type PasswordsOverview = z.infer<typeof passwordsOverviewSchema>;

/** Why the vault refused an add, an unlock or a removal. */
export const passwordFailureSchema = z.enum([
  "unavailable",
  "origin",
  "code_key",
  "incomplete",
  "unlock",
  "not_found",
  "failed",
]);
export type PasswordFailure = z.infer<typeof passwordFailureSchema>;

const field = (max: number) => z.string().trim().min(1).max(max);
const optional = (max: number) => z.string().trim().max(max).optional();

/** An item is filled in on its one site only; Hermes never fills a card or address without one. */
export const newPasswordSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("login"),
    label: field(120),
    site: field(2048),
    identifierType: z.enum(["email", "phone", "username"]),
    identifier: field(320),
    password: ownKey(secret(z.string().min(1).max(1024))),
    codeKey: ownKey(secret(z.string().trim().max(2048))).optional(),
  }),
  z.object({
    kind: z.literal("card"),
    label: field(120),
    site: field(2048),
    number: secret(z.string().regex(/^\d{12,19}$/)),
    expMonth: z.string().regex(/^(0[1-9]|1[0-2])$/),
    expYear: z.string().regex(/^20\d{2}$/),
    cvc: secret(z.string().regex(/^\d{3,4}$/)),
    name: optional(120),
    postalCode: optional(20),
  }),
  z.object({
    kind: z.literal("address"),
    label: field(120),
    site: field(2048),
    line1: field(200),
    line2: optional(200),
    city: field(120),
    region: optional(120),
    postalCode: field(20),
    country: field(120),
  }),
]);
export type NewPassword = z.infer<typeof newPasswordSchema>;

export const addPasswordInputSchema = z.object({
  botId: botIdSchema,
  /** More Bots that get their own copy of the same item. */
  alsoFor: z.array(botIdSchema).max(50).default([]),
  item: newPasswordSchema,
});

/** How saving went for each Bot asked for. */
export const addPasswordResultSchema = z.object({
  saved: z.array(botIdSchema),
  failed: z.array(z.object({ botId: botIdSchema, reason: passwordFailureSchema })),
});

/** The name a Bot's key is kept under in Hermes's credential store, such as `MCP_NOTES_API_KEY`. */
export const keyNameSchema = z.string().regex(/^[A-Za-z_][A-Za-z0-9_]{0,127}$/);

/** A key a Bot holds, as the Passwords page lists it: what it opens, never its value. */
export const botKeySchema = z.object({
  name: keyNameSchema,
  /** The Bot's connection this key opens, when one does. */
  connection: z.string().nullable(),
  /** The service Hermes names for it, such as a model provider. */
  provider: z.string().nullable(),
  description: z.string(),
  /** Whether the commands the Bot runs (its terminal, a routine's script) can read it. */
  commands: z.boolean(),
});
export type BotKey = z.infer<typeof botKeySchema>;

/** The name a person gives a new key: an upper-case variable name, such as `SHOP_ADMIN_TOKEN`. */
export const newKeyNameSchema = z.string().regex(/^[A-Z][A-Z0-9_]{2,63}$/);

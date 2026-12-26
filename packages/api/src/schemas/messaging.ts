import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { ownKey, secret, secretValues } from "./secret.ts";

// A Bot's messaging channels (Telegram, WhatsApp) and who may message it there, in Novogent's own
// terms: no Hermes field names, no credentials, no codes.

export const channelIdSchema = z.enum(["telegram", "whatsapp"]);
export type ChannelId = z.infer<typeof channelIdSchema>;

/** `self`: the person's own WhatsApp ("Message yourself"); `spare`: a number of the Bot's own. */
export const whatsAppModeSchema = z.enum(["self", "spare"]);
export type WhatsAppMode = z.infer<typeof whatsAppModeSchema>;

export const channelSchema = z.object({
  /** `starting`: saved, connecting or waiting for messaging to pick it up. */
  state: z.enum(["off", "starting", "on", "problem"]),
  problem: z.enum(["gateway_off", "startup_failed", "not_answering", "unlinked"]).nullable(),
  /** Reached through Hermes's shared bot; set up where that Hermes is managed. */
  shared: z.boolean(),
  /** Telegram: the bot's @username, when Novogent saw it at setup. */
  username: z.string().nullable(),
  /** WhatsApp: which kind of number, and the linked account when known. */
  mode: whatsAppModeSchema.nullable(),
  account: z.object({ name: z.string().nullable(), phone: z.string().nullable() }).nullable(),
});
export type Channel = z.infer<typeof channelSchema>;

/** A messaging platform as Hermes names it (`telegram`, `whatsapp`, a plugin's id). */
export const platformIdSchema = z.string().regex(/^[a-z][a-z0-9_]{0,31}$/);

/** A setting a messaging platform takes; its words are Hermes's own (English). */
export const platformFieldSchema = z.object({
  /** Hermes's name for it, such as `DISCORD_BOT_TOKEN`. */
  key: z.string(),
  label: z.string(),
  description: z.string(),
  help: z.string(),
  /** Where to get the value, when Hermes says. */
  url: z.string().nullable(),
  required: z.boolean(),
  /** Hermes has a value for it. Only a list's value leaves the server. */
  set: z.boolean(),
  /** A credential: typed masked and never shown again. */
  secret: z.boolean(),
  /** Comma-separated ids of the people or chats let in. */
  list: z.boolean(),
  advanced: z.boolean(),
  /** A list's saved value; null for every other field. */
  value: z.string().nullable(),
});
export type PlatformField = z.infer<typeof platformFieldSchema>;

/** A messaging platform other than Telegram and WhatsApp, set up from the fields Hermes declares. */
export const platformSchema = z.object({
  id: platformIdSchema,
  name: z.string(),
  description: z.string(),
  /** Hermes's setup guide for the platform. */
  guide: z.string().nullable(),
  /** `incomplete`: turned on, but a required setting is missing. */
  state: z.enum(["off", "incomplete", "starting", "on", "problem"]),
  problem: z.enum(["gateway_off", "startup_failed", "not_answering"]).nullable(),
  /** Its required settings are saved, so it can be turned on as it is. */
  configured: z.boolean(),
  shared: z.boolean(),
  /** Hermes's own words on what went wrong (English). */
  hermesSays: z.string().nullable(),
  /** The chat Hermes sends a Bot's routine results to on this platform. */
  homeChannel: z.string().nullable(),
  /** Email only: Hermes cannot tell yet who wrote a mail, so it drops every one. */
  dropsAllMail: z.boolean().optional(),
  /** The superadmin's only: everyone else gets an empty list. */
  fields: z.array(platformFieldSchema),
});
export type Platform = z.infer<typeof platformSchema>;

/**
 * What happens when somebody the Bot does not know writes to it alone. `pair`: they get a code and
 * their request waits for an owner; `decline`: one answer that the Bot is private; `ignore`: nothing.
 */
export const strangerRuleSchema = z.enum(["pair", "decline", "ignore"]);
export type StrangerRule = z.infer<typeof strangerRuleSchema>;

const channelPlaceSchema = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .regex(/^[^\s,]+$/, "One id, without spaces or commas");
const channelPlaces = z.array(channelPlaceSchema).max(200);

/**
 * When a Bot answers on a platform. A rule left out is one the platform does not have; null is one
 * set in the server's own files, whose value Hermes does not show and a new choice replaces.
 */
export const channelRulesSchema = z.object({
  /** In a shared channel the Bot answers only what mentions it. */
  mention: z.boolean().nullable().optional(),
  /** Channels, by the platform's own ids, where it answers everything all the same. */
  free: z.array(z.string()).nullable().optional(),
  /** The only channels it answers in; empty for every channel it is in. */
  allowed: z.array(z.string()).nullable().optional(),
  /** A channel's people share one conversation. The same for every Bot on that computer. */
  together: z.boolean().optional(),
  /** The same for every Bot of that computer on this platform. */
  strangers: strangerRuleSchema.optional(),
});
export type ChannelRules = z.infer<typeof channelRulesSchema>;
export type ChannelRule = keyof ChannelRules;

/** The rules to change; saving `together` or `strangers` restarts messaging. */
export const channelRulesInputSchema = z.strictObject({
  mention: z.boolean().optional(),
  free: channelPlaces.optional(),
  allowed: channelPlaces.optional(),
  together: z.boolean().optional(),
  strangers: strangerRuleSchema.optional(),
});
export type ChannelRulesInput = z.infer<typeof channelRulesInputSchema>;

/** The name the change log keeps a platform's rule under, beside the settings of Hermes itself. */
export const channelRuleKey = (platform: string, rule: ChannelRule): string =>
  `messaging.${platform}.${rule}`;

/** The platform and rule behind such a name; null for a setting of Hermes. */
export function channelRuleOf(key: string): { platform: string; rule: ChannelRule } | null {
  const [head, platform, name, ...rest] = key.split(".");
  const rule = channelRulesInputSchema.keyof().safeParse(name);
  return head === "messaging" && platform && rule.success && rest.length === 0
    ? { platform, rule: rule.data }
    : null;
}

/** A person's own account on a messaging platform, by the platform's own id. */
export const channelAccountSchema = z.object({
  id: z.string(),
  /** Whose it is. */
  name: z.string(),
  /** It is the reader's. */
  mine: z.boolean(),
});
export type ChannelAccount = z.infer<typeof channelAccountSchema>;

export const messagingOverviewSchema = z.object({
  /** Whether the person may set channels up and decide who gets in (the superadmin). */
  canManage: z.boolean(),
  /** Hermes's messaging process for this Bot; channels answer only while it runs. */
  gateway: z.enum(["running", "stopped"]),
  /** A channel was saved but messaging has not been restarted to pick it up. */
  restartNeeded: z.boolean(),
  channels: z.object({ telegram: channelSchema, whatsapp: channelSchema }),
  /** Every other messaging platform Hermes offers the Bot, in Hermes's order. */
  platforms: z.array(platformSchema),
  /** When the Bot answers, by platform. The superadmin's only: everyone else gets none. */
  rules: z.record(platformIdSchema, channelRulesSchema),
  /**
   * Who may run every command and approve the steps that wait, by platform, each by the platform's
   * own id. The superadmin's only: everyone else gets none.
   */
  owners: z.record(platformIdSchema, z.array(z.string())),
  /**
   * The accounts there that are somebody's own, by platform: what one writes to the Bot alone is
   * work for that person. The superadmin's only, as `owners`.
   */
  accounts: z.record(platformIdSchema, z.array(channelAccountSchema)),
  /** The platforms whose senders are proven, so an account there can be somebody's own. */
  provesSender: z.array(platformIdSchema),
});
export type MessagingOverview = z.infer<typeof messagingOverviewSchema>;

// A setup code and its link work as a credential: whoever opens or scans them first links their
// own account to the Bot. Marked secret, they reach a Bot's result hidden; a person sees them.
export const telegramSetupSchema = z.object({
  phase: z.enum(["waiting", "saving", "done", "expired", "failed"]),
  link: secret(z.string()),
  qr: secret(z.string()),
  expiresAt: z.number(),
  username: z.string().nullable(),
  failure: z.enum(["restarted", "claimed", "no_owner", "refused", "not_saved"]).nullable(),
  restart: z.enum(["started", "needed"]).nullable(),
});
export type TelegramSetup = z.infer<typeof telegramSetupSchema>;

export const whatsAppLinkSchema = z.object({
  phase: z.enum(["starting", "installing", "waiting", "saving", "done", "expired", "failed"]),
  mode: whatsAppModeSchema,
  qr: secret(z.string().nullable()),
  expiresAt: z.number().nullable(),
  account: z.object({ name: z.string().nullable(), phone: z.string().nullable() }).nullable(),
  failure: z
    .enum([
      "install",
      "logged_out",
      "elsewhere",
      "passkey",
      "busy",
      "not_saved",
      "unreachable",
      "unknown",
    ])
    .nullable(),
  restart: z.enum(["started", "needed"]).nullable(),
});
export type WhatsAppLink = z.infer<typeof whatsAppLinkSchema>;

export const channelSetupsSchema = z.object({
  telegram: telegramSetupSchema.nullable(),
  whatsapp: whatsAppLinkSchema.nullable(),
});
export type ChannelSetups = z.infer<typeof channelSetupsSchema>;

export const setupsInputSchema = z.object({
  botId: botIdSchema,
  /** A screen shows the WhatsApp code: keeps it alive (a code nobody looks at is let go). */
  watching: z.boolean().default(false),
});

/** The bot's display name in Telegram. */
export const telegramStartInputSchema = z.object({
  botId: botIdSchema,
  name: z.string().trim().min(1).max(64),
});

/** Why a Telegram setup did not start. */
export const TELEGRAM_START_ERRORS = ["unreachable", "service", "unknown"] as const;
export const telegramStartResultSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), setup: telegramSetupSchema }),
  z.object({ ok: z.literal(false), reason: z.enum(TELEGRAM_START_ERRORS) }),
]);

/** A BotFather token: digits, a colon and a secret. Hermes checks it again before saving. */
export const telegramTokenSchema = z
  .string()
  .trim()
  .regex(/^\d{3,20}:[A-Za-z0-9_-]{20,200}$/, "Not a Telegram bot token");

export const telegramLinkInputSchema = z.object({
  botId: botIdSchema,
  token: ownKey(secret(telegramTokenSchema)),
});
export const telegramLinkResultSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), restart: z.enum(["none", "needed"]) }),
  z.object({ ok: z.literal(false), reason: z.enum(["refused"]) }),
]);

export const whatsAppStartInputSchema = z.object({
  botId: botIdSchema,
  mode: whatsAppModeSchema,
  /** Put an earlier link aside and pair afresh (WhatsApp must be off for the Bot). */
  fresh: z.boolean().default(false),
});

export const channelInputSchema = z.object({ botId: botIdSchema, channel: channelIdSchema });

/** Hermes checks any platform it serves, Telegram and WhatsApp among them. */
export const checkInputSchema = z.object({ botId: botIdSchema, channel: platformIdSchema });

/** What Hermes's own check of a channel found. */
export const channelCheckSchema = z.object({
  verdict: z.enum([
    /** Connected; anyone can write. */
    "open",
    /** Connected; only the people on its list. */
    "listed",
    /** Connected; people get in once allowed. */
    "paired",
    /** Connected, but nobody can get through yet. */
    "nobody",
    /** Email: connected, but Hermes cannot tell who wrote a mail and drops every one. */
    "senders_unknown",
    "connected",
    "off",
    "incomplete",
    "gateway_off",
    "not_yet",
    "failing",
  ]),
});
export type ChannelCheck = z.infer<typeof channelCheckSchema>;

export const turnOffResultSchema = z.object({ ok: z.literal(true) });
export const gatewayResultSchema = z.object({ running: z.boolean() });

const settingKeySchema = z.string().regex(/^[A-Z][A-Z0-9_]{0,127}$/);

/**
 * A change to one platform. `values` replace saved settings, `clear` removes them, and `enabled`
 * left out keeps the platform on or off as it is. Which values are secrets Hermes says per setting
 * (`PlatformField.secret`), so the record carries the mark and its procedure tells them apart.
 */
export const platformSaveInputSchema = z.object({
  botId: botIdSchema,
  platform: platformIdSchema,
  enabled: z.boolean().optional(),
  values: secretValues(
    z
      .record(settingKeySchema, z.string().trim().min(1).max(8192))
      .refine((values) => Object.keys(values).length <= 64),
  ).default({}),
  clear: z.array(settingKeySchema).max(64).default([]),
  /** When the Bot answers there; a Bot itself sets `mention` and `free` alone. */
  rules: channelRulesInputSchema.optional(),
  /**
   * The platform's own id of somebody who may run every command there and answers the steps that
   * wait for approval. Marked as a secret because only a person names them, never a Bot.
   */
  owner: secret(z.string().trim().min(1).max(200)).optional(),
  /** The id of somebody who no longer may. */
  removeOwner: secret(z.string().trim().min(1).max(200)).optional(),
  /**
   * With `owner`: true says the account is the caller's own, so what it writes to the Bot alone is
   * their work; false says it is nobody's. Only a person says so, never a Bot.
   */
  mine: secret(z.boolean()).optional(),
});

/** `field`: the setting Hermes's refusal concerns, when it can be told; null for the whole form. */
export const platformSaveResultSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), restart: z.enum(["none", "needed"]) }),
  z.object({ ok: z.literal(false), field: z.string().nullable(), message: z.string() }),
]);
export type PlatformSaveResult = z.infer<typeof platformSaveResultSchema>;

/** Someone asking to message a Bot; one approval lets them in. */
export const accessRequestSchema = z.object({
  botId: botIdSchema,
  platform: platformIdSchema,
  requestId: z.string(),
  /** The name the platform gave them; empty when it gave none. */
  userName: z.string(),
  /** Telegram user ids are shown when there is no name; a WhatsApp id never is. */
  userId: z.string(),
  /** Milliseconds since the epoch, to the minute. */
  at: z.number(),
});
export type AccessRequest = z.infer<typeof accessRequestSchema>;

export const allowedPersonSchema = z.object({
  platform: platformIdSchema,
  userId: z.string(),
  userName: z.string(),
  at: z.number().nullable(),
});
export type AllowedPerson = z.infer<typeof allowedPersonSchema>;

export const peopleSchema = z.object({
  pending: z.array(accessRequestSchema),
  allowed: z.array(allowedPersonSchema),
});
export type People = z.infer<typeof peopleSchema>;

export const requestInputSchema = z.object({
  botId: botIdSchema,
  platform: platformIdSchema,
  requestId: z.string().regex(/^[0-9a-fA-F]{16}$/),
});

export const allowResultSchema = z.object({ ok: z.boolean() });

export const revokeInputSchema = z.object({
  botId: botIdSchema,
  platform: platformIdSchema,
  userId: z.string().min(1).max(200),
});

export const accessRequestsSchema = z.object({
  requests: z.array(accessRequestSchema),
  offline: z.array(botIdSchema),
});

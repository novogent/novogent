import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { secret } from "./secret.ts";
import { topicIdSchema } from "./topics.ts";

/** How many addresses one person may have. */
export const MY_MAIL_MAX = 5;
/** How many mails of one person start work in an hour. */
export const MAILS_AN_HOUR = 20;
/** The largest mail a Bot takes, its files included. */
export const MAIL_MB = 25;

/**
 * One plain address in small letters. Hermes compares a writer's address the same way, so letters
 * outside ASCII, which it leaves as they are, are not taken.
 */
export const mailAddressSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .regex(/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/);

const host = z
  .string()
  .trim()
  .toLowerCase()
  .max(253)
  .regex(/^[a-z0-9-]+(\.[a-z0-9-]+)+$/);

// The names `packages/db/src/schema/mail.ts` keeps; a client may not import that file.
const TROUBLES = ["signIn", "unreachable", "channel", "missing"] as const;
const REASONS = ["unknown", "automated", "unproven", "rights", "large", "many"] as const;
const FAILURES = ["read", "work", "unsent"] as const;

export const mailTroubleSchema = z.enum(TROUBLES);
export type MailTrouble = z.infer<typeof mailTroubleSchema>;

export const botMailAddressSchema = z.object({
  /** What people write to; null while the Bot has none. */
  address: z.string().nullable(),
  /** When the mailbox was last looked at (ms). */
  lookedAt: z.number().nullable(),
  /** Why the last look brought nothing. */
  trouble: mailTroubleSchema.nullable(),
  /** The mailbox behind it, for an owner only. */
  mailbox: z.string().optional(),
  /** The caller's own confirmed addresses, from which a mail starts work. */
  mine: z.array(z.string()),
});
export type BotMailAddress = z.infer<typeof botMailAddressSchema>;

export const setUpMailSchema = z.object({
  botId: botIdSchema,
  /** The mailbox's own sign-in address. */
  mailbox: mailAddressSchema,
  /** What people write to when it is not the mailbox itself: a plus form, or one that forwards. */
  address: mailAddressSchema.optional(),
  password: secret(z.string().min(1).max(1000)),
  imap: host,
  smtp: host,
});

/**
 * Why an address was not set up: a trouble of the mailbox, `receiver` while no sender could be told
 * from a forger, or `taken` when another Bot has the address or answers from the mailbox.
 */
export const mailRefusalSchema = z.enum([...TROUBLES, "receiver", "taken"]);
export type MailRefusal = z.infer<typeof mailRefusalSchema>;

export const keptMailSchema = z.object({
  id: z.string(),
  from: z.string(),
  name: z.string().nullable(),
  subject: z.string(),
  at: z.number(),
  reason: z.enum(REASONS),
});
export type KeptMail = z.infer<typeof keptMailSchema>;

export const myMailSchema = z.object({
  address: z.string(),
  confirmed: z.boolean(),
  /** When the newest link was sent (ms). */
  sentAt: z.number(),
});
export type MyMail = z.infer<typeof myMailSchema>;

/** Why no link went: nothing can send one, too many, somebody else's address, or the mail service. */
export const linkRefusalSchema = z.enum(["noMailbox", "tooMany", "taken", "unsent"]);
export type LinkRefusal = z.infer<typeof linkRefusalSchema>;

/** A mail in the person's name that started nothing or whose answer did not go. */
export const mailNoticeSchema = z.object({
  id: z.string(),
  botId: botIdSchema,
  /** The address it was written to. */
  address: z.string(),
  subject: z.string(),
  at: z.number(),
  what: z.enum([...REASONS, ...FAILURES]),
  topic: topicIdSchema.nullable(),
});
export type MailNotice = z.infer<typeof mailNoticeSchema>;

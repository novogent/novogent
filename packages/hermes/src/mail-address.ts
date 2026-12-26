import { z } from "zod";

import type { HermesApi } from "./api";
import type { HermesHub } from "./hub";
import { EMAIL } from "./mail-senders";
import { readPlatforms, savePlatform } from "./messaging";
import { PLUGIN } from "./plugin-links";

// The mailbox behind a Bot's own mail address. Its account lies in the Bot's profile under Hermes's
// names for its email channel, which stays off: Novogent's plugin reads the mailbox, because the
// channel knows no person of the company, drops strangers without a trace and says nothing of
// automated mail. What a mail says is another person's word to the server, so every answer is read
// with a limit of its own.

/** Longer than the plugin waits for a mail server that does not answer. */
const MAILBOX_MS = 120_000;

/** Why a mailbox could not be used: `channel`: Hermes's own email channel reads it; `missing`: no account. */
export const mailTroubleSchema = z.enum(["signIn", "unreachable", "channel", "missing"]);
export type MailTrouble = z.infer<typeof mailTroubleSchema>;

const messageId = z.string().max(400);

export const mailHeadSchema = z.object({
  uid: z.number().int().positive(),
  size: z.number().int().nonnegative(),
  id: messageId.nullable(),
  /** The mails before it in its thread, oldest first. */
  thread: z.array(messageId).max(20),
  /** The writer's address in small letters; empty when the mail names none that can be read. */
  from: z.string().max(320),
  name: z.string().max(200).nullable(),
  subject: z.string().max(300),
  /** A machine wrote it. */
  automated: z.boolean(),
  /** The mail server named at setup confirmed the writer's domain. */
  proven: z.boolean(),
});
export type MailHead = z.infer<typeof mailHeadSchema>;

const troubled = z.object({ trouble: mailTroubleSchema });
const well = z.object({ trouble: z.null() });

export const mailLookSchema = z.union([
  well.extend({
    /** The mailbox's numbering: with another one the numbers known before mean nothing. */
    validity: z.number().int().nonnegative(),
    last: z.number().int().nonnegative(),
    /** More mail waits than one look reads; an older plugin does not say. */
    more: z.boolean().default(false),
    mails: z.array(mailHeadSchema).max(25),
  }),
  troubled,
]);
export type MailLook = z.infer<typeof mailLookSchema>;

export const takenMailSchema = z.object({
  /** What the person wrote themselves; empty when they only forwarded. */
  words: z.string().max(5000),
  /** What stands below it: another person's words, or an earlier mail. */
  material: z.string().max(5000),
  /** The file with the whole text, unless it is short. */
  whole: z.string().max(1000).nullable(),
  files: z.array(z.object({ name: z.string().max(200), path: z.string().max(1000) })).max(10),
  /** How many files stayed behind. */
  left: z.number().int().nonnegative(),
});
export type TakenMail = z.infer<typeof takenMailSchema>;

/** `mail` is null once it is gone, or no longer proves its writer. */
export const mailTakeSchema = z.union([
  well.extend({ mail: takenMailSchema.nullable() }),
  troubled,
]);
export type MailTake = z.infer<typeof mailTakeSchema>;

/** `sent` false: the mail server refused it, so nothing went. */
export const mailSentSchema = z.union([
  well.extend({ sent: z.boolean(), id: messageId.nullable() }),
  troubled,
]);
export type MailSent = z.infer<typeof mailSentSchema>;

export const mailMovedSchema = z.union([well.extend({ moved: z.boolean() }), troubled]);
const learnedSchema = z.union([
  well.extend({ receiver: z.string().max(300).nullable() }),
  troubled,
]);

type Api = Pick<HermesApi, "request">;

const ask = <T>(
  api: Api,
  name: string,
  profile: string,
  body: object,
  schema: z.ZodType<T>,
): Promise<T> =>
  api.request("POST", `/api/plugins/${PLUGIN}/mail/${name}`, {
    body: { profile, ...body },
    schema,
    timeoutMs: MAILBOX_MS,
  });

export interface MailAccount {
  mailbox: string;
  password: string;
  imap: string;
  smtp: string;
}

/**
 * Signs in to the mailbox both ways, finds the name its mail server signs with and only then puts
 * the account into the profile, with Hermes's own email channel left off. A null `receiver` means
 * that no sender could be told from a forger; then, as with any trouble, the profile is unchanged.
 */
export async function setUpMailbox(
  hub: HermesHub,
  profile: string,
  { mailbox, password, imap, smtp }: MailAccount,
): Promise<z.infer<typeof learnedSchema>> {
  const account = { mailbox, password, imap, smtp };
  const learned = await ask(hub.api, "learn", profile, account, learnedSchema);
  if (learned.trouble === null && learned.receiver)
    await savePlatform(hub, profile, EMAIL, {
      enabled: false,
      env: {
        EMAIL_ADDRESS: mailbox,
        EMAIL_PASSWORD: password,
        EMAIL_IMAP_HOST: imap,
        EMAIL_SMTP_HOST: smtp,
      },
    });
  return learned;
}

/** Takes the account out of the profile; one that the email channel uses by now stays. */
export async function clearMailbox(hub: HermesHub, profile: string): Promise<void> {
  const channel = (await readPlatforms(hub, profile)).find(({ id }) => id === EMAIL);
  if (channel?.enabled) return;
  await savePlatform(hub, profile, EMAIL, {
    enabled: false,
    clear: ["EMAIL_ADDRESS", "EMAIL_PASSWORD", "EMAIL_IMAP_HOST", "EMAIL_SMTP_HOST"],
  });
}

/** The heads of what came since `after`, at most 25; without it, only where the mailbox stands now. */
export const look = (
  api: Api,
  profile: string,
  asked: { address: string; receiver: string; validity: number | null; after: number | null },
): Promise<MailLook> => ask(api, "look", profile, asked, mailLookSchema);

/** Reads one mail's words and puts its files where the Bot reads them. */
export const take = (
  api: Api,
  profile: string,
  asked: { validity: number; uid: number; receiver: string; sender: string },
): Promise<MailTake> => ask(api, "take", profile, asked, mailTakeSchema);

export interface OutgoingMail {
  address: string;
  /** The Bot's name, as the reader's mail program shows it. */
  name: string;
  to: string;
  subject: string;
  text: string;
  /** Names the mail, so that a reply to it is known; the same key is the same mail. */
  key: string;
  answers: string | null;
  thread: string[];
}

/** Sends one mail. When this throws, nobody knows whether it went. */
export const send = (api: Api, profile: string, mail: OutgoingMail): Promise<MailSent> =>
  ask(api, "send", profile, mail, mailSentSchema);

/** Moves a mail to the mailbox's bin; `moved` is false where the mail service has none to offer. */
export const remove = (api: Api, profile: string, mail: { validity: number; uid: number }) =>
  ask(api, "delete", profile, mail, mailMovedSchema);

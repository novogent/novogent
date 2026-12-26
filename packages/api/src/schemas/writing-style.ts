import { z } from "zod";

import { botIdSchema } from "./bots.ts";
import { hostedAccountIdSchema } from "./hosted-apps.ts";

/** The person's own words on how they write: a page of a few lines. */
export const STYLE_MAX = 2000;
export const STYLE_LINE_MAX = 200;
export const LEARNED_QUESTION_MAX = 200;
export const LEARNED_TEXT_MAX = 1000;

/** One reading opens this many conversations and stops for the person to look at the result. */
export const SENT_MAIL_BATCH = 30;
/** All readings together open no more than this many. */
export const SENT_MAIL_MOST = 200;
/** An answer older than this is not read. */
export const SENT_MAIL_MONTHS = 6;

const oneLine = z
  .string()
  .trim()
  .min(1)
  .max(STYLE_LINE_MAX)
  .regex(/^[^\n\r]+$/);

/** How many earlier answers one read hands a Bot, the closest to what it asked about first. */
export const STYLE_ANSWERS_SHOWN = 20;

export const readStyleSchema = z.object({
  /** The question to answer, so that the closest earlier answers come first. */
  about: z.string().trim().max(1000).optional(),
});

/** How a person writes and answers, as a Bot that drafts for them follows it. */
export const writingStyleSchema = z.object({
  /** One line each: the person's own words, then what they kept of what was learned. */
  lines: z.string(),
  /** Answers the person gave before, ready to send again. */
  answers: z.array(z.object({ question: z.string(), answer: z.string() })),
  /** Earlier answers that did not fit; `about` with other words finds them. */
  moreAnswers: z.number(),
  /** How the person decides, by their own yes. */
  rules: z.array(z.string()),
  /** Said once, in the person's own chat, while nobody asked them yet. */
  offer: z.string().optional(),
});
export type WritingStyle = z.infer<typeof writingStyleSchema>;

/** A label by its id in the mailbox, or words the mail service searches for. Never everything. */
export const sentMailScopeSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("label"),
    id: z.string().min(1).max(200),
    name: z.string().min(1).max(300),
  }),
  z.object({ kind: z.literal("search"), words: z.string().trim().min(2).max(200) }),
]);

export const sentMailTroubleSchema = z.enum([
  "signIn",
  "unreadable",
  "account",
  "signedOut",
  "model",
  /** The Bot's computer restarted or did not answer until the end. */
  "interrupted",
]);
export type SentMailTrouble = z.infer<typeof sentMailTroubleSchema>;

export const learnedSchema = z.object({
  id: z.string(),
  kind: z.enum(["tone", "answer", "rule"]),
  question: z.string().nullable(),
  text: z.string(),
  /** In how many of the conversations read it came up. */
  times: z.number(),
  kept: z.boolean(),
});
export type Learned = z.infer<typeof learnedSchema>;

export const writingPageSchema = z.object({
  /** The person's own words; empty until they write some. */
  lines: z.string(),
  learning: z
    .object({
      state: z.enum(["offered", "declined", "reading", "read", "failed"]),
      botId: z.string().nullable(),
      mailbox: z.string().nullable(),
      scope: sentMailScopeSchema.nullable(),
      /** Conversations read so far. */
      conversations: z.number(),
      /** Whether "Read more" would find some within the limits. */
      more: z.boolean(),
      trouble: sentMailTroubleSchema.nullable(),
    })
    .nullable(),
  learned: z.array(learnedSchema),
});
export type WritingPage = z.infer<typeof writingPageSchema>;

/**
 * A mailbox a Bot reaches. `own`: the caller signed in to it, which is what makes it theirs here;
 * `nameless`: one of several accounts without a name, so a call could reach another one.
 */
export const mailboxSchema = z.object({
  botId: z.string(),
  accountId: z.string(),
  /** Its address; empty for somebody else's mailbox, unless the caller is an owner. */
  label: z.string(),
  stands: z.enum(["own", "nameless", "signIn", "notOwn"]),
});
export type Mailbox = z.infer<typeof mailboxSchema>;
export const mailboxesSchema = z.object({
  mailboxes: z.array(mailboxSchema),
  /** Bots whose accounts could not be read. */
  unread: z.array(z.string()),
  /** The caller may connect an account. */
  connects: z.boolean(),
});

export const mailboxInputSchema = z.object({
  botId: botIdSchema,
  accountId: hostedAccountIdSchema,
});
export const mailboxLabelsSchema = z.object({
  trouble: sentMailTroubleSchema.nullable(),
  labels: z.array(z.object({ id: z.string(), name: z.string() })),
});
export const learnInputSchema = mailboxInputSchema.extend({ scope: sentMailScopeSchema });

/**
 * Why no reading started. `held`: the company or the Bot is paused or over its budget; `mailbox`:
 * the account is not the caller's any more; `limit`: everything within the limits was read.
 */
export const learnResultSchema = z.object({
  refused: z.enum(["held", "busy", "mailbox", "limit"]).nullable(),
});
export type LearnRefusal = NonNullable<z.infer<typeof learnResultSchema>["refused"]>;

export const learnedIdSchema = z.object({ id: z.string().min(1).max(100) });
/** What the person had before them when they kept all: what came in since waits for its own look. */
export const keepAllLearnedSchema = z.object({
  ids: z.array(learnedIdSchema.shape.id).min(1).max(1000),
});
/** Keeps one thing that was learned, changed to these words when they are given. */
export const keepLearnedSchema = learnedIdSchema.extend({
  question: z.string().trim().min(1).max(LEARNED_QUESTION_MAX).optional(),
  text: z.string().trim().min(1).max(LEARNED_TEXT_MAX).optional(),
});

export const saveStyleSchema = z.object({ lines: z.string().trim().max(STYLE_MAX) });
export const addStyleLineSchema = z.object({ line: oneLine });
